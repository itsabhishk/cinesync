/**
 * WebRTC hook — platform-aware.
 * Web: uses the browser's built-in RTCPeerConnection / getUserMedia.
 * iOS/Android: uses react-native-webrtc.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';

// ── Platform shim ──────────────────────────────────────────────────────────
let RTCPeerConnection, RTCIceCandidate, RTCSessionDescription, mediaDevices;

if (Platform.OS === 'web') {
  RTCPeerConnection   = window.RTCPeerConnection;
  RTCIceCandidate     = window.RTCIceCandidate;
  RTCSessionDescription = window.RTCSessionDescription;
  mediaDevices        = navigator.mediaDevices;
} else {
  // Lazy require so Metro doesn't try to bundle it for web
  const rnWebRTC     = require('react-native-webrtc');
  RTCPeerConnection  = rnWebRTC.RTCPeerConnection;
  RTCIceCandidate    = rnWebRTC.RTCIceCandidate;
  RTCSessionDescription = rnWebRTC.RTCSessionDescription;
  mediaDevices       = rnWebRTC.mediaDevices;
}

// ── ICE servers ────────────────────────────────────────────────────────────
const ICE_SERVERS = (() => {
  const servers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnUrl  = process.env.EXPO_PUBLIC_TURN_URL;
  const turnUser = process.env.EXPO_PUBLIC_TURN_USER;
  const turnPass = process.env.EXPO_PUBLIC_TURN_PASS;

  if (turnUrl && turnUser && turnPass) {
    servers.push({ urls: `turn:${turnUrl}`, username: turnUser, credential: turnPass });
    servers.push({ urls: `turn:${turnUrl}?transport=tcp`, username: turnUser, credential: turnPass });
    servers.push({ urls: `turns:${turnUrl}:443?transport=tcp`, username: turnUser, credential: turnPass });
  }

  return servers;
})();

// ── Hook ───────────────────────────────────────────────────────────────────
export function useWebRTC({ socket, users, mySocketId }) {
  const [localStream, setLocalStream]   = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const peersRef = useRef({});

  // Start local media
  useEffect(() => {
    let stream;
    (async () => {
      try {
        if (Platform.OS === 'web') {
          stream = await mediaDevices.getUserMedia({ audio: true, video: true });
        } else {
          stream = await mediaDevices.getUserMedia({ audio: true, video: true });
        }
        setLocalStream(stream);
      } catch (e) {
        console.warn('Could not get media:', e.message);
      }
    })();
    return () => {
      if (stream) {
        if (Platform.OS === 'web') {
          stream.getTracks().forEach((t) => t.stop());
        } else {
          stream.getTracks().forEach((t) => t.stop());
        }
      }
    };
  }, []);

  const createPeer = useCallback(
    (targetId, isInitiator, stream) => {
      if (peersRef.current[targetId]) return peersRef.current[targetId];

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      if (stream) {
        if (Platform.OS === 'web') {
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        } else {
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        }
      }

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) {
          socket?.emit('webrtc_ice', {
            targetId,
            candidate: Platform.OS === 'web' ? candidate.toJSON() : candidate.toJSON(),
          });
        }
      };

      pc.ontrack = ({ streams }) => {
        if (streams && streams[0]) {
          setRemoteStreams((prev) => ({ ...prev, [targetId]: streams[0] }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
          removePeer(targetId);
        }
      };

      peersRef.current[targetId] = pc;

      if (isInitiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => socket?.emit('webrtc_offer', { targetId, offer: pc.localDescription }))
          .catch((e) => console.warn('Offer error:', e));
      }

      return pc;
    },
    [socket]
  );

  function removePeer(socketId) {
    if (peersRef.current[socketId]) {
      peersRef.current[socketId].close();
      delete peersRef.current[socketId];
    }
    setRemoteStreams((prev) => {
      const next = { ...prev };
      delete next[socketId];
      return next;
    });
  }

  useEffect(() => {
    if (!socket || !localStream) return;

    socket.on('webrtc_offer', async ({ fromId, offer }) => {
      const pc = createPeer(fromId, false, localStream);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('webrtc_answer', { targetId: fromId, answer: pc.localDescription });
    });

    socket.on('webrtc_answer', async ({ fromId, answer }) => {
      const pc = peersRef.current[fromId];
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
    });

    socket.on('webrtc_ice', async ({ fromId, candidate }) => {
      const pc = peersRef.current[fromId];
      if (pc) {
        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); }
        catch (e) { console.warn('ICE error:', e); }
      }
    });

    socket.on('user_joined', ({ socketId }) => {
      if (socketId !== mySocketId) createPeer(socketId, true, localStream);
    });

    socket.on('user_left', ({ socketId }) => removePeer(socketId));

    return () => {
      socket.off('webrtc_offer');
      socket.off('webrtc_answer');
      socket.off('webrtc_ice');
      socket.off('user_joined');
      socket.off('user_left');
    };
  }, [socket, localStream, mySocketId, createPeer]);

  useEffect(() => {
    return () => {
      Object.values(peersRef.current).forEach((pc) => pc.close());
      peersRef.current = {};
    };
  }, []);

  const toggleAudio = useCallback(() => {
    if (!localStream) return;
    localStream.getAudioTracks().forEach((t) => { t.enabled = !t.enabled; });
    setAudioEnabled((v) => !v);
  }, [localStream]);

  const toggleVideo = useCallback(() => {
    if (!localStream) return;
    localStream.getVideoTracks().forEach((t) => { t.enabled = !t.enabled; });
    setVideoEnabled((v) => !v);
  }, [localStream]);

  return { localStream, remoteStreams, audioEnabled, videoEnabled, toggleAudio, toggleVideo };
}
