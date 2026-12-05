'use strict';

const joinForm = document.getElementById('joinForm');
const usernameInput = document.getElementById('usernameInput');
const roomCodeInput = document.getElementById('roomCodeInput');
const backendInput = document.getElementById('backendInput');
const joinBtn = document.getElementById('joinBtn');
const leaveBtn = document.getElementById('leaveBtn');
const statusEl = document.getElementById('status');
const roomDisplay = document.getElementById('roomDisplay');
const currentCodeEl = document.getElementById('currentCode');

// Restore persisted values
chrome.storage.local.get(['username', 'backendUrl'], ({ username, backendUrl }) => {
  if (username) usernameInput.value = username;
  if (backendUrl) backendInput.value = backendUrl;
});

// Check current state
chrome.runtime.sendMessage({ type: 'GET_STATE' }, ({ roomCode, connected }) => {
  if (roomCode) {
    showInRoom(roomCode, connected);
  }
});

function showInRoom(code, connected) {
  joinForm.style.display = 'none';
  roomDisplay.style.display = 'block';
  currentCodeEl.textContent = code;
  leaveBtn.style.display = 'block';
  statusEl.textContent = connected ? '✅ Connected' : '⏳ Connecting…';
}

function showJoinForm() {
  joinForm.style.display = 'block';
  roomDisplay.style.display = 'none';
  leaveBtn.style.display = 'none';
  statusEl.textContent = 'Not in a room';
}

joinBtn.addEventListener('click', () => {
  const username = usernameInput.value.trim();
  const roomCode = roomCodeInput.value.trim().toUpperCase();
  const backendUrl = backendInput.value.trim() || undefined;

  if (!username) { statusEl.textContent = 'Enter your name.'; return; }
  if (roomCode.length !== 6) { statusEl.textContent = 'Room code must be 6 characters.'; return; }

  if (backendUrl) {
    chrome.storage.local.set({ backendUrl });
  }
  chrome.storage.local.set({ username });

  statusEl.textContent = 'Joining…';
  chrome.runtime.sendMessage(
    { type: 'JOIN_ROOM', roomCode, username, backendUrl },
    ({ ok }) => {
      if (ok) {
        showInRoom(roomCode, false);
        statusEl.textContent = '⏳ Connecting…';
        // Poll connection state briefly
        let tries = 0;
        const poll = setInterval(() => {
          chrome.runtime.sendMessage({ type: 'GET_STATE' }, ({ connected }) => {
            if (connected) {
              statusEl.textContent = '✅ Connected';
              clearInterval(poll);
            } else if (++tries > 10) {
              statusEl.textContent = 'Could not connect to backend.';
              clearInterval(poll);
            }
          });
        }, 500);
      } else {
        statusEl.textContent = 'Failed to join.';
      }
    }
  );
});

leaveBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'LEAVE_ROOM' }, () => {
    showJoinForm();
  });
});
