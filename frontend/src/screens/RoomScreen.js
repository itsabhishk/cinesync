import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Share,
  Alert,
  Linking,
  useWindowDimensions,
  Platform,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRoom } from '../hooks/useRoom';
import { useWebRTC } from '../hooks/useWebRTC';
import { VideoGrid } from '../components/VideoGrid';
import { MediaControls } from '../components/MediaControls';
import { ChatPanel } from '../components/ChatPanel';

const OTT_LINKS = [
  { label: 'Netflix', web: 'https://netflix.com', ios: 'nflx://', android: 'https://netflix.com' },
  { label: 'Prime', web: 'https://primevideo.com', ios: 'aiv://', android: 'https://primevideo.com' },
  {
    label: 'JioHotstar',
    web: 'https://www.jiohotstar.com',
    ios: 'hotstar://',
    android: 'https://www.jiohotstar.com',
  },
];

export function RoomScreen({ route, navigation }) {
  const { roomCode, username } = route.params;
  const [chatOpen, setChatOpen] = useState(false);
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const { users, messages, playback, error, sendPlay, sendPause, sendSeek, sendMessage, getSocketId, socket, drift } =
    useRoom({ roomCode, username });

  const mySocketId = getSocketId();
  const { localStream, remoteStreams, audioEnabled, videoEnabled, toggleAudio, toggleVideo } = useWebRTC({
    socket,
    users,
    mySocketId,
  });

  if (error) {
    Alert.alert('Room Error', error, [{ text: 'Go Back', onPress: () => navigation.goBack() }]);
  }

  async function copyCode() {
    await Clipboard.setStringAsync(roomCode);
    Alert.alert('Copied!', `Room code ${roomCode} copied.`);
  }

  async function shareInvite() {
    try {
      await Share.share({ message: `Join my CineSync room! Code: ${roomCode}` });
    } catch (e) {
      console.warn(e);
    }
  }

  function openOTT(item) {
    if (Platform.OS === 'web') {
      window.open(item.web, '_blank');
      return;
    }
    const deep = Platform.OS === 'ios' ? item.ios : item.android;
    Linking.canOpenURL(deep).then((supported) => {
      Linking.openURL(supported ? deep : item.web);
    });
  }

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.codeRow}>
          <Text style={styles.codeLabel}>Room: </Text>
          <Text style={styles.code}>{roomCode}</Text>
          <TouchableOpacity onPress={copyCode} style={styles.copyBtn}>
            <Text style={styles.copyText}>Copy</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={shareInvite} style={styles.copyBtn}>
            <Text style={styles.copyText}>Invite</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.userCount}>{users.length} in room</Text>
      </View>

      {/* OTT links */}
      <View style={styles.ottRow}>
        {OTT_LINKS.map((ott) => (
          <TouchableOpacity key={ott.label} style={styles.ottBtn} onPress={() => openOTT(ott)}>
            <Text style={styles.ottText}>Open {ott.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Main area */}
      <View style={[styles.main, isWide && styles.mainWide]}>
        {/* Video grid */}
        <View style={[styles.videoArea, isWide && styles.videoAreaWide]}>
          <VideoGrid
            localStream={localStream}
            remoteStreams={remoteStreams}
            users={users}
            mySocketId={mySocketId}
            audioEnabled={audioEnabled}
            videoEnabled={videoEnabled}
          />
        </View>

        {/* Chat panel — side on wide screens, bottom sheet toggle on narrow */}
        {(isWide || chatOpen) && (
          <View style={[styles.chatArea, isWide && styles.chatAreaWide]}>
            <ChatPanel messages={messages} onSend={sendMessage} username={username} />
          </View>
        )}
      </View>

      {/* Media controls */}
      <MediaControls
        playback={playback}
        onPlay={sendPlay}
        onPause={sendPause}
        onSeek={sendSeek}
        drift={drift}
      />

      {/* AV + chat toggle controls */}
      <View style={styles.controlBar}>
        <TouchableOpacity style={[styles.avBtn, !audioEnabled && styles.avBtnOff]} onPress={toggleAudio}>
          <Text style={styles.avBtnText}>{audioEnabled ? '🎤' : '🔇'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.avBtn, !videoEnabled && styles.avBtnOff]} onPress={toggleVideo}>
          <Text style={styles.avBtnText}>{videoEnabled ? '📷' : '🚫'}</Text>
        </TouchableOpacity>
        {!isWide && (
          <TouchableOpacity style={styles.avBtn} onPress={() => setChatOpen((v) => !v)}>
            <Text style={styles.avBtnText}>💬{messages.length > 0 ? ` ${messages.filter((m) => !m.system).length}` : ''}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0d0d0d',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
    flexWrap: 'wrap',
    gap: 8,
  },
  backBtn: { marginRight: 8 },
  backText: { color: '#e94560', fontSize: 14 },
  codeRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  codeLabel: { color: '#555', fontSize: 13 },
  code: { color: '#fff', fontWeight: 'bold', fontSize: 16, letterSpacing: 2, marginRight: 8 },
  copyBtn: {
    backgroundColor: '#1a1a2e',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 6,
  },
  copyText: { color: '#e94560', fontSize: 12 },
  userCount: { color: '#555', fontSize: 12 },
  ottRow: {
    flexDirection: 'row',
    padding: 8,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a2e',
  },
  ottBtn: {
    backgroundColor: '#1a1a2e',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ottText: { color: '#aaa', fontSize: 12 },
  main: { flex: 1 },
  mainWide: { flexDirection: 'row' },
  videoArea: { flex: 1 },
  videoAreaWide: { flex: 2 },
  chatArea: { flex: 1, maxHeight: 300 },
  chatAreaWide: { flex: 1, maxHeight: undefined },
  controlBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    padding: 10,
    backgroundColor: '#111',
    borderTopWidth: 1,
    borderTopColor: '#222',
  },
  avBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1a1a2e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avBtnOff: { backgroundColor: '#3a0010' },
  avBtnText: { fontSize: 20 },
});
