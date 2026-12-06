import React, { useRef, useEffect } from 'react';
import { View, StyleSheet, Text, ScrollView, Dimensions, Platform } from 'react-native';

const { width } = Dimensions.get('window');

// Web video tile using a plain <video> element
function WebVideoTile({ stream, style }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: '#16213e' }}
    />
  );
}

// Native video tile using RTCView (lazy-required so web never touches it)
function NativeVideoTile({ stream }) {
  const { RTCView } = require('react-native-webrtc');
  return (
    <RTCView
      streamURL={stream.toURL()}
      style={{ flex: 1 }}
      objectFit="cover"
      mirror
    />
  );
}

export function VideoGrid({ localStream, remoteStreams, users, mySocketId, audioEnabled, videoEnabled }) {
  const tiles = [
    { key: 'local', stream: localStream, label: 'You', isLocal: true },
    ...Object.entries(remoteStreams).map(([socketId, stream]) => {
      const user = users.find((u) => u.socketId === socketId);
      return { key: socketId, stream, label: user?.username || socketId.slice(0, 6), isLocal: false };
    }),
  ].slice(0, 6);

  const tileCount = tiles.length;
  const cols = tileCount <= 1 ? 1 : tileCount <= 4 ? 2 : 3;
  const tileWidth = (width - 32 - (cols - 1) * 8) / cols;
  const tileHeight = tileWidth * 0.75;

  return (
    <ScrollView contentContainerStyle={styles.grid}>
      <View style={[styles.row, { flexWrap: 'wrap', gap: 8 }]}>
        {tiles.map((tile) => (
          <View key={tile.key} style={[styles.tile, { width: tileWidth, height: tileHeight }]}>
            {tile.stream && (!tile.isLocal || videoEnabled) ? (
              Platform.OS === 'web' ? (
                <WebVideoTile stream={tile.stream} />
              ) : (
                <NativeVideoTile stream={tile.stream} />
              )
            ) : (
              <View style={styles.noVideo}>
                <Text style={styles.avatar}>{(tile.label || '?')[0].toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.labelBadge}>
              <Text style={styles.labelText} numberOfLines={1}>
                {tile.isLocal ? (audioEnabled ? '🎤 ' : '🔇 ') : ''}{tile.label}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { padding: 16 },
  row: { flexDirection: 'row' },
  tile: { backgroundColor: '#1a1a2e', borderRadius: 12, overflow: 'hidden', position: 'relative' },
  noVideo: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#16213e' },
  avatar: { fontSize: 36, color: '#e94560', fontWeight: 'bold' },
  labelBadge: {
    position: 'absolute', bottom: 6, left: 6,
    backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6,
  },
  labelText: { color: '#fff', fontSize: 11 },
});
