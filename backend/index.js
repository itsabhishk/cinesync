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
app.post('/room/create', (req, res) => {
  let code;
  do {
    code = generateRoomCode();
  } while (rooms[code]);

  rooms[code] = {
    users: {},
    playback: { isPlaying: false, currentTime: 0, updatedAt: Date.now() },
  };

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
  socket.on('join_room', ({ roomCode, username }) => {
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
  socket.on('play', ({ currentTime }) => {
    const code = socket.data.roomCode;
    if (!code || !rooms[code]) return;

    rooms[code].playback = { isPlaying: true, currentTime, updatedAt: Date.now() };
    socket.to(code).emit('play', { currentTime, from: socket.data.username });
  });

  socket.on('pause', ({ currentTime }) => {
    const code = socket.data.roomCode;
    if (!code || !rooms[code]) return;

    rooms[code].playback = { isPlaying: false, currentTime, updatedAt: Date.now() };
    socket.to(code).emit('pause', { currentTime, from: socket.data.username });
  });

  socket.on('seek', ({ currentTime }) => {
    const code = socket.data.roomCode;
    if (!code || !rooms[code]) return;

    rooms[code].playback.currentTime = currentTime;
    rooms[code].playback.updatedAt = Date.now();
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
  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    const username = socket.data.username;

    if (code && rooms[code]) {
      delete rooms[code].users[socket.id];

      // Clean up empty rooms
      if (Object.keys(rooms[code].users).length === 0) {
        delete rooms[code];
        console.log(`[room] ${code} closed (empty)`);
      } else {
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

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`CineSync backend running on port ${PORT}`);
});
