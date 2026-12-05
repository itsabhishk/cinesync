# 🎬 CineSync

Watch movies and shows in sync with friends — across web, iOS, Android, and any OTT platform via browser extension.

---

## Project structure

```
cinesync/
├── backend/          Node.js + Express + Socket.io server
├── frontend/         Expo (React Native) app — web, iOS, Android
├── extension/        Chrome/Firefox browser extension (Manifest V3)
└── README.md
```

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 18+ |
| npm | 9+ |
| Expo CLI | `npm install -g expo-cli` (or use `npx expo`) |
| Chrome or Firefox | for the extension |

---

## 1 — Run the backend

```bash
cd cinesync/backend
npm install        # first time only
npm start          # starts on http://localhost:3001
```

Verify: open `http://localhost:3001/health` — you should see `{"status":"ok"}`.

Environment variable:
```
PORT=3001          # change the port if needed
```

---

## 2 — Run the frontend (Expo)

```bash
cd cinesync/frontend
npm install        # first time only
npx expo start
```

A QR code and menu appear. Press:
- `w` → open in browser (web)
- `i` → open in iOS Simulator
- `a` → open in Android emulator
- Scan the QR with the **Expo Go** app on a physical device

**Point to your backend:** by default the app connects to `http://localhost:3001`.  
For a physical device or remote server, set the env var before starting:

```bash
EXPO_PUBLIC_BACKEND_URL=http://YOUR_IP:3001 npx expo start
```

---

## 3 — Load the browser extension

### Chrome / Chromium / Edge

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `cinesync/extension` folder

### Firefox

1. Open `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on…**
3. Select `cinesync/extension/manifest.json`

> **Note:** Firefox does not fully support Manifest V3 service workers yet.  
> For production Firefox support, convert `background.js` to a background page (MV2).

---

## 4 — Using CineSync end-to-end

### Scenario: two people watching Netflix together

**Person A (host)**

1. Open the CineSync app (web or mobile).
2. Enter a username and tap **Create Room**.
3. Share the 6-character room code with Person B.
4. In the browser, click the CineSync extension icon.
5. Enter the same username and the room code, then click **Join Room**.
6. Navigate to Netflix and start playing a movie.

**Person B (viewer)**

1. Open the CineSync app and tap **Join Room**, enter the code.
2. Install the extension and join the same room code.
3. Open Netflix to the same movie.

**What happens:**  
Every play, pause, and seek on either person's player is relayed to everyone in the room via the extension ↔ backend ↔ extension chain. The video tiles in the app show live video chat.

---

## 5 — Architecture

```
Browser Extension (content.js)
  │  chrome.runtime.sendMessage (play/pause/seek)
  ▼
Background service worker (background.js)
  │  Socket.io  ◄──────────────────────────────────────────────┐
  ▼                                                              │
Backend (index.js :3001)   ───── broadcasts to all room members ┘
  │  Socket.io
  ▼
Expo Frontend (RoomScreen.js)
  ├─ MediaControls  →  sendPlay / sendPause / sendSeek
  ├─ VideoGrid      ←  WebRTC streams (react-native-webrtc)
  └─ ChatPanel      ↔  chat_message events
```

---

## 6 — API reference (backend)

| Method | Path | Body | Response |
|--------|------|------|----------|
| POST | `/room/create` | — | `{ roomCode: "ABC123" }` |
| GET | `/room/:code` | — | `{ exists, userCount }` |
| GET | `/health` | — | `{ status: "ok" }` |

### Socket.io events

**Client → server**

| Event | Payload |
|-------|---------|
| `join_room` | `{ roomCode, username }` |
| `play` | `{ currentTime }` |
| `pause` | `{ currentTime }` |
| `seek` | `{ currentTime }` |
| `chat_message` | `{ message }` |
| `webrtc_offer` | `{ targetId, offer }` |
| `webrtc_answer` | `{ targetId, answer }` |
| `webrtc_ice` | `{ targetId, candidate }` |

**Server → client**

| Event | Payload |
|-------|---------|
| `playback_state` | `{ isPlaying, currentTime }` |
| `room_users` | `[ { socketId, username } ]` |
| `user_joined` | `{ socketId, username, timestamp }` |
| `user_left` | `{ socketId, username, timestamp }` |
| `play` | `{ currentTime, from }` |
| `pause` | `{ currentTime, from }` |
| `seek` | `{ currentTime, from }` |
| `chat_message` | `{ socketId, username, message, timestamp }` |
| `webrtc_offer` | `{ fromId, username, offer }` |
| `webrtc_answer` | `{ fromId, answer }` |
| `webrtc_ice` | `{ fromId, candidate }` |

---

## 7 — Deploy the backend (Render — recommended)

Render offers a free Web Service tier with a one-click Redis add-on via Upstash.

### Steps

1. Push `cinesync/backend` to a GitHub repo.
2. Go to [render.com](https://render.com) → **New Web Service** → connect the repo.
3. Set **Start command** to `node index.js`, **Port** to `3001`.
4. **Add Redis:** In your Render service → **Add-ons** → search for **Upstash Redis** (free tier available). Render automatically sets `REDIS_URL` in your service's environment variables.
5. Deploy — Render gives you a `https://` URL automatically.
6. Set `EXPO_PUBLIC_BACKEND_URL` to that URL in the frontend.

### Alternative: Railway

1. **Install the Railway CLI**
   ```bash
   npm install -g @railway/cli
   ```

2. **Login**
   ```bash
   railway login
   ```

3. **Deploy the backend**
   ```bash
   cd cinesync/backend
   railway init          # creates a new project, pick a name
   railway up            # builds the Dockerfile and deploys
   ```

4. **Get your live URL**
   ```bash
   railway domain        # e.g. https://cinesync-backend-production.up.railway.app
   ```

5. **Point the frontend to it**
   ```bash
   cd cinesync/frontend
   EXPO_PUBLIC_BACKEND_URL=https://YOUR_RAILWAY_URL npx expo start
   ```

6. **Point the extension to it**  
   Open `cinesync/extension/background.js` and change:
   ```js
   const BACKEND_URL = 'https://YOUR_RAILWAY_URL';
   ```
   Then reload the extension in `chrome://extensions`.

---

## 8 — Production notes

- **Backend URL:** update `BACKEND_URL` in `extension/background.js` and set `EXPO_PUBLIC_BACKEND_URL` for the frontend.
- **STUN/TURN:** the app uses Google's public STUN servers. For NAT traversal on restrictive networks, add a TURN server to `ICE_SERVERS` in `frontend/src/hooks/useWebRTC.js`.
- **HTTPS required:** browsers block camera/mic access on non-HTTPS origins. Put the backend behind a reverse proxy with TLS for production.
- **In-memory store:** rooms are lost on backend restart. For persistence, replace the `rooms` object with Redis.
- **Extension:** the popup lets users override the backend URL — useful for a deployed server.

---

## 9 — Production checklist

Run through this before submitting to the app stores.

- [ ] Render backend deployed and health check returns `{"status":"ok"}`
- [ ] `REDIS_URL` set in Render environment variables (Upstash add-on)
- [ ] `EXPO_PUBLIC_BACKEND_URL` set to the deployed backend URL
- [ ] TURN server credentials set in `frontend/src/hooks/useWebRTC.js` (required for restrictive NATs)
- [ ] Privacy policy hosted at a public URL and linked from the app store listing
- [ ] App icons replaced with final brand assets (`frontend/assets/icon.png`, `splash.png`, `adaptive-icon.png`, `favicon.png`)
- [ ] EAS build run (`eas build --platform all`) and artefacts reviewed
- [ ] App Store (iOS) submission initiated via EAS Submit or App Store Connect
- [ ] Play Store (Android) submission initiated via EAS Submit or Google Play Console
