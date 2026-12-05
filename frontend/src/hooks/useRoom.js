import { useState, useEffect, useCallback, useRef } from 'react';
import { getSocket, disconnectSocket } from '../utils/socket';

export function useRoom({ roomCode, username }) {
  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [playback, setPlayback] = useState({ isPlaying: false, currentTime: 0 });
  const [error, setError] = useState(null);
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    if (!socket.connected) socket.connect();

    socket.emit('join_room', { roomCode, username });

    socket.on('error', ({ message }) => setError(message));
    socket.on('room_users', setUsers);
    socket.on('playback_state', setPlayback);

    socket.on('play', ({ currentTime }) =>
      setPlayback({ isPlaying: true, currentTime })
    );
    socket.on('pause', ({ currentTime }) =>
      setPlayback({ isPlaying: false, currentTime })
    );
    socket.on('seek', ({ currentTime }) =>
      setPlayback((p) => ({ ...p, currentTime }))
    );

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
      socket.off('chat_message');
      socket.off('user_joined');
      socket.off('user_left');
      disconnectSocket();
    };
  }, [roomCode, username]);

  const sendPlay = useCallback((currentTime) => {
    socketRef.current?.emit('play', { currentTime });
    setPlayback({ isPlaying: true, currentTime });
  }, []);

  const sendPause = useCallback((currentTime) => {
    socketRef.current?.emit('pause', { currentTime });
    setPlayback({ isPlaying: false, currentTime });
  }, []);

  const sendSeek = useCallback((currentTime) => {
    socketRef.current?.emit('seek', { currentTime });
    setPlayback((p) => ({ ...p, currentTime }));
  }, []);

  const sendMessage = useCallback((message) => {
    socketRef.current?.emit('chat_message', { message });
  }, []);

  const getSocketId = useCallback(() => socketRef.current?.id, []);

  return {
    users,
    messages,
    playback,
    error,
    sendPlay,
    sendPause,
    sendSeek,
    sendMessage,
    getSocketId,
    socket: socketRef.current,
  };
}
