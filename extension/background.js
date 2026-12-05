/**
 * CineSync background service worker (Manifest V3)
 *
 * Manages the Socket.io connection to the backend.
 * Relays playback events between the content script and the room.
 *
 * Socket.io is not available as an ES module in service workers, so we use
 * the CDN UMD build imported as an importScripts call, then fall back to
 * a plain WebSocket handshake for environments that block importScripts.
 *
 * We use a lightweight WebSocket-based socket.io client polyfill here because
 * Manifest V3 service workers cannot use importScripts with remote URLs
 * (CSP) and cannot bundle large node_modules.  The class below implements
 * the socket.io v4 wire protocol over a plain WebSocket.
 */

// ── Minimal Socket.io v4 client over WebSocket ────────────────────────────
class MiniSocketIO {
  constructor(url) {
    this.url = url;
    this.listeners = {};
    this.ws = null;
    this.pingInterval = null;
    this.connected = false;
    this._sid = null;
  }

  on(event, fn) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(fn);
    return this;
  }

  off(event, fn) {
    if (!this.listeners[event]) return;
    this.listeners[event] = fn
      ? this.listeners[event].filter((f) => f !== fn)
      : [];
  }

  _emit(event, ...args) {
    (this.listeners[event] || []).forEach((fn) => fn(...args));
  }

  connect() {
    // socket.io v4 polling handshake then upgrade to WebSocket
    const httpBase = this.url.replace(/^ws/, 'http');
    fetch(`${httpBase}/socket.io/?EIO=4&transport=polling`)
      .then((r) => r.text())
      .then((raw) => {
        // Raw looks like: 0{"sid":"...","upgrades":["websocket"],...}
        const json = JSON.parse(raw.slice(1));
        this._sid = json.sid;
        const wsUrl =
          this.url.replace(/^http/, 'ws') +
          `/socket.io/?EIO=4&transport=websocket&sid=${this._sid}`;
        this.ws = new WebSocket(wsUrl);
        this.ws.onopen = () => {
          // Send upgrade probe
          this.ws.send('2probe');
        };
        this.ws.onmessage = ({ data }) => this._handleFrame(data);
        this.ws.onclose = () => {
          this.connected = false;
          clearInterval(this.pingInterval);
          this._emit('disconnect');
        };
        this.ws.onerror = (e) => this._emit('error', e);
      })
      .catch((e) => this._emit('error', e));
  }

  _handleFrame(data) {
    if (data === '3probe') {
      // Upgrade complete
      this.ws.send('5'); // UPGRADE packet
      this.connected = true;
      this.pingInterval = setInterval(() => {
        if (this.ws.readyState === WebSocket.OPEN) this.ws.send('3');
      }, 20000);
      this._emit('connect');
      return;
    }
    if (data === '2') {
      this.ws.send('3'); // pong
      return;
    }
    // socket.io message packet starts with "42"
    if (data.startsWith('42')) {
      try {
        const payload = JSON.parse(data.slice(2));
        const [event, ...args] = payload;
        this._emit(event, ...args);
      } catch {}
    }
  }

  emit(event, data) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send('42' + JSON.stringify([event, data]));
  }

  disconnect() {
    clearInterval(this.pingInterval);
    this.ws?.close();
    this.ws = null;
    this.connected = false;
    this._sid = null;
  }
}

// ── State ──────────────────────────────────────────────────────────────────
let socket = null;
let currentRoom = null;
let currentUsername = null;

const BACKEND_URL = 'http://localhost:3001'; // users update this for production

// ── Storage helpers ────────────────────────────────────────────────────────
async function loadState() {
  const data = await chrome.storage.local.get(['roomCode', 'username', 'backendUrl']);
  return data;
}

async function saveState(partial) {
  await chrome.storage.local.set(partial);
}

// ── Socket management ──────────────────────────────────────────────────────
function ensureSocket(backendUrl) {
  const url = backendUrl || BACKEND_URL;
  if (socket && socket.connected) return socket;
  if (socket) socket.disconnect();

  socket = new MiniSocketIO(url);

  socket.on('connect', () => {
    console.log('[cinesync] socket connected');
    if (currentRoom) {
      socket.emit('join_room', { roomCode: currentRoom, username: currentUsername });
    }
  });

  socket.on('disconnect', () => {
    console.log('[cinesync] socket disconnected');
  });

  // Incoming playback events → push to all OTT tabs
  socket.on('play', ({ currentTime }) => broadcastToTabs({ type: 'REMOTE_PLAY', currentTime }));
  socket.on('pause', ({ currentTime }) => broadcastToTabs({ type: 'REMOTE_PAUSE', currentTime }));
  socket.on('seek', ({ currentTime }) => broadcastToTabs({ type: 'REMOTE_SEEK', currentTime }));

  socket.connect();
  return socket;
}

async function broadcastToTabs(msg) {
  const tabs = await chrome.tabs.query({});
  const ottPatterns = [
    /netflix\.com/,
    /primevideo\.com/,
    /amazon\.com.*video/,
    /jiohotstar\.com/,
    /hotstar\.com/,
    /youtube\.com/,
    /disneyplus\.com/,
  ];
  for (const tab of tabs) {
    if (tab.url && ottPatterns.some((p) => p.test(tab.url))) {
      chrome.tabs.sendMessage(tab.id, msg).catch(() => {});
    }
  }
}

// ── Message handler (from popup or content script) ────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    const { backendUrl } = await loadState();
    const url = backendUrl || BACKEND_URL;

    if (msg.type === 'JOIN_ROOM') {
      currentRoom = msg.roomCode;
      currentUsername = msg.username || 'Guest';
      await saveState({ roomCode: msg.roomCode, username: msg.username });
      const s = ensureSocket(url);
      if (s.connected) {
        s.emit('join_room', { roomCode: currentRoom, username: currentUsername });
      }
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'LEAVE_ROOM') {
      currentRoom = null;
      currentUsername = null;
      await saveState({ roomCode: null });
      socket?.disconnect();
      socket = null;
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'GET_STATE') {
      const state = await loadState();
      sendResponse({ roomCode: state.roomCode, connected: socket?.connected || false });
      return;
    }

    // Events from content script
    if (!currentRoom || !socket?.connected) {
      sendResponse({ ok: false, reason: 'not_in_room' });
      return;
    }

    if (msg.type === 'VIDEO_PLAY') {
      socket.emit('play', { currentTime: msg.currentTime });
    } else if (msg.type === 'VIDEO_PAUSE') {
      socket.emit('pause', { currentTime: msg.currentTime });
    } else if (msg.type === 'VIDEO_SEEK') {
      socket.emit('seek', { currentTime: msg.currentTime });
    }

    sendResponse({ ok: true });
  })();

  return true; // keep channel open for async sendResponse
});

// ── Restore state on service worker restart ───────────────────────────────
loadState().then(({ roomCode, username, backendUrl }) => {
  if (roomCode) {
    currentRoom = roomCode;
    currentUsername = username || 'Guest';
    ensureSocket(backendUrl || BACKEND_URL);
  }
});
