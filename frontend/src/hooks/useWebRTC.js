/**
 * WebRTC hook using react-native-webrtc.
 * On web, react-native-webrtc shims the browser's native WebRTC.
 * Each peer does a full mesh: when a new user joins, every existing peer
 * sends them an offer; the new user answers each one.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
} from 'react-native-webrtc';

// ICE servers: STUN (always free) + optional TURN for mobile/NAT traversal.
// Set EXPO_PUBLIC_TURN_URL, EXPO_PUBLIC_TURN_USER, EXPO_PUBLIC_TURN_PASS
// to enable TURN. Free public TURN via Metered (metered.ca) or Open Relay
// (openrelay.metered.ca) — sign up at https://www.metered.ca/stun-turn
const ICE_SERVERS = (() => {
  const servers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnUrl  = process.env.EXPO_PUBLIC_TURN_URL;
  const turnUser = process.env.EXPO_PUBLIC_TURN_USER;
  const turnPass = process.env.EXPO_PUBLIC_TURN_PASS;

  if (turnUrl && turnUser && turnPass) {
    // UDP — fastest, works through most NATs
    servers.push({ urls: `turn:${turnUrl}`, username: turnUser, credential: turnPass });
    // TCP fallback — works through strict firewalls
    servers.push({ urls: `turn:${turnUrl}?transport=tcp`, username: turnUser, credential: turnPass });
    // TLS fallback — works through the strictest firewalls (port 443)
    servers.push({ urls: `turns:${turnUrl}:443?transport=tcp`, username: turnUser, credential: turnPass });
  }

  return servers;
})();

export function useWebRTC({ socket, users, mySocketId }) {
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({}); // { socketId: MediaStream }
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const peersRef = useRef({}); // { socketId: RTCPeerConnection }

  // Start local media
  useEffect(() => {
    let stream;
    (async () => {
      try {
        stream = await mediaDevices.getUserMedia({ audio: true, video: true });
        setLocalStream(stream);
      } catch (e) {
        console.warn('Could not get media:', e.message);
      }
    })();
    return () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const createPeer = useCallback(
    (targetId, isInitiator, stream) => {
      if (peersRef.current[targetId]) return peersRef.current[targetId];

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }

      pc.onicecandidate = ({ candidate }) => {
        if (candidate) {
          socket?.emit('webrtc_ice', { targetId, candidate: candidate.toJSON() });
        }
      };

      pc.ontrack = ({ streams }) => {
        if (streams && streams[0]) {
          setRemoteStreams((prev) => ({ ...prev, [targetId]: streams[0] }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'closed' ||
          pc.connectionState === 'disconnected'
        ) {
          removePeer(targetId);
        }
      };

      peersRef.current[targetId] = pc;

      if (isInitiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() =>
            socket?.emit('webrtc_offer', { targetId, offer: pc.localDescription })
          )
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

  // Handle signaling events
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
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (e) {
          console.warn('ICE error:', e);
        }
      }
    });

    socket.on('user_joined', ({ socketId }) => {
      // We initiate the offer to the new joiner
      if (socketId !== mySocketId) {
        createPeer(socketId, true, localStream);
      }
    });

    socket.on('user_left', ({ socketId }) => {
      removePeer(socketId);
    });

    return () => {
      socket.off('webrtc_offer');
      socket.off('webrtc_answer');
      socket.off('webrtc_ice');
      socket.off('user_joined');
      socket.off('user_left');
    };
  }, [socket, localStream, mySocketId, createPeer]);

  // Cleanup all peers on unmount
  useEffect(() => {
    return () => {
      Object.values(peersRef.current).forEach((pc) => pc.close());
      peersRef.current = {};
    };
  }, []);

  const toggleAudio = useCallback(() => {
    if (!localStream) return;
    localStream.getAudioTracks().forEach((t) => {
      t.enabled = !t.enabled;
    });
    setAudioEnabled((v) => !v);
  }, [localStream]);

  const toggleVideo = useCallback(() => {
    if (!localStream) return;
    localStream.getVideoTracks().forEach((t) => {
      t.enabled = !t.enabled;
    });
    setVideoEnabled((v) => !v);
  }, [localStream]);

  return {
    localStream,
    remoteStreams,
    audioEnabled,
    videoEnabled,
    toggleAudio,
    toggleVideo,
  };
}
