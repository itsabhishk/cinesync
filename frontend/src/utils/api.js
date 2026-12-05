import { BACKEND_URL } from './socket';

export async function createRoom() {
  const res = await fetch(`${BACKEND_URL}/room/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error('Failed to create room');
  return res.json(); // { roomCode }
}

export async function checkRoom(code) {
  const res = await fetch(`${BACKEND_URL}/room/${code.toUpperCase()}`);
  if (res.status === 404) return { exists: false };
  if (!res.ok) throw new Error('Server error');
  return res.json(); // { exists, userCount }
}
