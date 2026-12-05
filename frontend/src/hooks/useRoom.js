import { useState, useEffect, useCallback, useRef } from 'react';
import { getSocket, disconnectSocket } from '../utils/socket';

export function useRoom({ roomCode, username }) {
  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [playback, setPlayback] = useState({ isPlaying: false, currentTime: 0 });
  const [drift, setDrift] = useState({ seconds: 0, corrected: false });
  const [error, setError] = useState(null);
  const socketRef = useRef(null);
  // Keep a ref to current playback so the heartbeat handler sees fresh values
  const playbackRef = useRef({ isPlaying: false, currentTime: 0 });

  // Keep ref in sync with state
  const updatePlayback = useCallback((next) => {
    const resolved = typeof next === 'function' ? next(playbackRef.current) : next;
    playbackRef.current = resolved;
    setPlayback(resolved);
  }, []);

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    if (!socket.connected) socket.connect();

    socket.emit('join_room', { roomCode, username });

    socket.on('error', ({ message }) => setError(message));
    socket.on('room_users', setUsers);
    socket.on('playback_state', (state) => updatePlayback(state));

    socket.on('play', ({ currentTime }) =>
      updatePlayback({ isPlaying: true, currentTime })
    );
    socket.on('pause', ({ currentTime }) =>
      updatePlayback({ isPlaying: false, currentTime })
    );
    socket.on('seek', ({ currentTime }) =>
      updatePlayback((p) => ({ ...p, currentTime }))
    );

    // ── Drift correction ────────────────────────────────────────────────────
    socket.on('sync_heartbeat', (heartbeat) => {
      const latency = (Date.now() - heartbeat.serverTime) / 2; // ms
      const expected = heartbeat.currentTime + latency / 1000; // seconds
      const local = playbackRef.current.currentTime;
      const driftSecs = Math.abs(local - expected);

      if (driftSecs > 2) {
        // Hard correction: snap and notify room
        socket.emit('seek', { currentTime: expected });
        updatePlayback((p) => ({ ...p, currentTime: expected }));
        setDrift({ seconds: driftSecs, corrected: true });
      } else if (driftSecs > 0.5) {
        // Soft correction: adjust local state only, no seek broadcast
        updatePlayback((p) => ({ ...p, currentTime: expected }));
        setDrift({ seconds: driftSecs, corrected: false });
      } else {
        setDrift({ seconds: driftSecs, corrected: false });
      }
    });
    // ────────────────────────────────────────────────────────────────────────

    socket.on('chat_message', (msg) =>
      setMessages((prev) => [...prev.slice(-199), msg])
    );

    socket.on('user_joined', (info) => {
      setMessages((prev) => [
        ...prev.slice(-199),
        { system: true, message: `${info.username} joined`, timestamp: info.timestamp },
      ]);
    });

    socket.on('user_left', (info) => {
      setMessages((prev) => [
        ...prev.slice(-199),
        { system: true, message: `${info.username} left`, timestamp: info.timestamp },
      ]);
    });

    return () => {
      socket.off('error');
      socket.off('room_users');
      socket.off('playback_state');
      socket.off('play');
      socket.off('pause');
      socket.off('seek');
      socket.off('sync_heartbeat');
      socket.off('chat_message');
      socket.off('user_joined');
      socket.off('user_left');
      disconnectSocket();
    };
  }, [roomCode, username]);

  const sendPlay = useCallback((currentTime) => {
    socketRef.current?.emit('play', { currentTime });
    updatePlayback({ isPlaying: true, currentTime });
  }, []);

  const sendPause = useCallback((currentTime) => {
    socketRef.current?.emit('pause', { currentTime });
    updatePlayback({ isPlaying: false, currentTime });
  }, []);

  const sendSeek = useCallback((currentTime) => {
    socketRef.current?.emit('seek', { currentTime });
    updatePlayback((p) => ({ ...p, currentTime }));
  }, []);

  const sendMessage = useCallback((message) => {
    socketRef.current?.emit('chat_message', { message });
  }, []);

  const getSocketId = useCallback(() => socketRef.current?.id, []);

  return {
    users,
    messages,
    playback,
    drift,
    error,
    sendPlay,
    sendPause,
    sendSeek,
    sendMessage,
    getSocketId,
    socket: socketRef.current,
  };
}
