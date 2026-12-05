const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

app.use(cors());
app.use(express.json());

// ── Redis (optional) ──────────────────────────────────────────────────────────
let redisClient = null;

async function initRedis() {
  if (!process.env.REDIS_URL) return;
  try {
    const Redis = require('ioredis');
    const client = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      connectTimeout: 5000,
      maxRetriesPerRequest: 1,
    });
    await client.connect();
    redisClient = client;
    console.log('[redis] connected');

    // Load any surviving rooms into memory
    const keys = await redisClient.keys('room:*');
    for (const key of keys) {
      const data = await redisClient.get(key);
      if (data) {
        const code = key.replace('room:', '');
        try {
          const parsed = JSON.parse(data);
          // Restore playback snapshot only; sockets are gone after restart
          rooms[code] = { users: {}, playback: parsed.playback || { isPlaying: false, currentTime: 0, updatedAt: Date.now() } };
          console.log(`[redis] restored room ${code}`);
        } catch (_) {}
      }
    }
  } catch (err) {
    console.warn(`[redis] not available, running in-memory only: ${err.message}`);
    redisClient = null;
  }
}

async function redisSaveRoom(code) {
  if (!redisClient || !rooms[code]) return;
  try {
    await redisClient.set(
      `room:${code}`,
      JSON.stringify({ playback: rooms[code].playback }),
      'EX',
      7200
    );
  } catch (err) {
    console.warn(`[redis] save error: ${err.message}`);
  }
}

async function redisDeleteRoom(code) {
  if (!redisClient) return;
  try {
    await redisClient.del(`room:${code}`);
  } catch (err) {
    console.warn(`[redis] delete error: ${err.message}`);
  }
}

// In-memory store
// rooms: { [roomCode]: { users: { [socketId]: { username, socketId } }, playback: { isPlaying, currentTime, updatedAt } } }
const rooms = {};

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getRoomUsers(roomCode) {
  if (!rooms[roomCode]) return [];
  return Object.values(rooms[roomCode].users);
}

// REST: create a room
app.post('/room/create', async (req, res) => {
  let code;
  do {
    code = generateRoomCode();
  } while (rooms[code]);

  rooms[code] = {
    users: {},
    playback: { isPlaying: false, currentTime: 0, updatedAt: Date.now() },
  };

  await redisSaveRoom(code);
  res.json({ roomCode: code });
});

// REST: check if room exists
app.get('/room/:code', (req, res) => {
  const code = req.params.code.toUpperCase();
  if (rooms[code]) {
    res.json({ exists: true, userCount: Object.keys(rooms[code].users).length });
  } else {
    res.status(404).json({ exists: false });
  }
});

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Socket.io
io.on('connection', (socket) => {
  console.log(`[socket] connected: ${socket.id}`);

  // ── Join room ──────────────────────────────────────────────────────────────
  socket.on('join_room', async ({ roomCode, username }) => {
    const code = roomCode.toUpperCase();

    if (!rooms[code]) {
      socket.emit('error', { message: 'Room not found' });
      return;
    }

    socket.join(code);
    socket.data.roomCode = code;
    socket.data.username = username || `Guest_${socket.id.slice(0, 4)}`;

    rooms[code].users[socket.id] = {
      socketId: socket.id,
      username: socket.data.username,
    };

    await redisSaveRoom(code);

    // Send current playback state to the joining user
    socket.emit('playback_state', rooms[code].playback);

    // Send current user list to everyone
    io.to(code).emit('room_users', getRoomUsers(code));

    // Announce join
    io.to(code).emit('user_joined', {
      socketId: socket.id,
      username: socket.data.username,
      timestamp: Date.now(),
    });

    console.log(`[room] ${socket.data.username} joined ${code}`);
  });

  // ── Playback sync ──────────────────────────────────────────────────────────
  socket.on('play', async ({ currentTime }) => {
    const code = socket.data.roomCode;
    if (!code || !rooms[code]) return;

    rooms[code].playback = { isPlaying: true, currentTime, updatedAt: Date.now() };
    await redisSaveRoom(code);
    socket.to(code).emit('play', { currentTime, from: socket.data.username });
  });

  socket.on('pause', async ({ currentTime }) => {
    const code = socket.data.roomCode;
    if (!code || !rooms[code]) return;

    rooms[code].playback = { isPlaying: false, currentTime, updatedAt: Date.now() };
    await redisSaveRoom(code);
    socket.to(code).emit('pause', { currentTime, from: socket.data.username });
  });

  socket.on('seek', async ({ currentTime }) => {
    const code = socket.data.roomCode;
    if (!code || !rooms[code]) return;

    rooms[code].playback.currentTime = currentTime;
    rooms[code].playback.updatedAt = Date.now();
    await redisSaveRoom(code);
    socket.to(code).emit('seek', { currentTime, from: socket.data.username });
  });

  // ── Text chat ──────────────────────────────────────────────────────────────
  socket.on('chat_message', ({ message }) => {
    const code = socket.data.roomCode;
    if (!code || !rooms[code]) return;
    if (!message || !message.trim()) return;

    const payload = {
      socketId: socket.id,
      username: socket.data.username,
      message: message.trim().slice(0, 500),
      timestamp: Date.now(),
    };

    io.to(code).emit('chat_message', payload);
  });

  // ── WebRTC signaling ───────────────────────────────────────────────────────
  // SFU-style: each peer sends offer/answer/ICE addressed to a specific target socket
  socket.on('webrtc_offer', ({ targetId, offer }) => {
    io.to(targetId).emit('webrtc_offer', {
      fromId: socket.id,
      username: socket.data.username,
      offer,
    });
  });

  socket.on('webrtc_answer', ({ targetId, answer }) => {
    io.to(targetId).emit('webrtc_answer', {
      fromId: socket.id,
      answer,
    });
  });

  socket.on('webrtc_ice', ({ targetId, candidate }) => {
    io.to(targetId).emit('webrtc_ice', {
      fromId: socket.id,
      candidate,
    });
  });

  // ── Disconnect ─────────────────────────────────────────────────────────────
  socket.on('disconnect', async () => {
    const code = socket.data.roomCode;
    const username = socket.data.username;

    if (code && rooms[code]) {
      delete rooms[code].users[socket.id];

      // Clean up empty rooms
      if (Object.keys(rooms[code].users).length === 0) {
        delete rooms[code];
        await redisDeleteRoom(code);
        console.log(`[room] ${code} closed (empty)`);
      } else {
        await redisSaveRoom(code);
        io.to(code).emit('room_users', getRoomUsers(code));
        io.to(code).emit('user_left', {
          socketId: socket.id,
          username,
          timestamp: Date.now(),
        });
      }
    }

    console.log(`[socket] disconnected: ${socket.id}`);
  });
});

// ── Heartbeat: drift correction ───────────────────────────────────────────────
// Every 5 s emit sync_heartbeat to rooms with 2+ users
setInterval(() => {
  for (const [code, room] of Object.entries(rooms)) {
    if (Object.keys(room.users).length < 2) continue;

    const { isPlaying, currentTime, updatedAt } = room.playback;
    const estimatedTime = isPlaying
      ? currentTime + (Date.now() - updatedAt) / 1000
      : currentTime;

    io.to(code).emit('sync_heartbeat', {
      isPlaying,
      currentTime: estimatedTime,
      serverTime: Date.now(),
    });
  }
}, 5000);

const PORT = process.env.PORT || 3001;

initRedis().then(() => {
  server.listen(PORT, () => {
    console.log(`CineSync backend running on port ${PORT}`);
  });
});
