import React, { useState } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import Slider from '@react-native-community/slider';

export function MediaControls({ playback, drift, onPlay, onPause, onSeek, duration = 7200 }) {
  const [seeking, setSeeking] = useState(false);
  const [seekValue, setSeekValue] = useState(0);

  const { isPlaying, currentTime } = playback;

  function formatTime(secs) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Text style={styles.time}>{formatTime(seeking ? seekValue : currentTime)}</Text>

        <View style={styles.sliderWrap}>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={duration}
            value={seeking ? seekValue : currentTime}
            minimumTrackTintColor="#e94560"
            maximumTrackTintColor="#444"
            thumbTintColor="#e94560"
            onSlidingStart={(v) => { setSeeking(true); setSeekValue(v); }}
            onValueChange={(v) => setSeekValue(v)}
            onSlidingComplete={(v) => { setSeeking(false); onSeek(v); }}
          />
        </View>

        <Text style={styles.time}>{formatTime(duration)}</Text>
      </View>

      <View style={styles.buttons}>
        <TouchableOpacity
          style={styles.mainBtn}
          onPress={() => (isPlaying ? onPause(currentTime) : onPlay(currentTime))}
        >
          <Text style={styles.mainBtnText}>{isPlaying ? '⏸' : '▶'}</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.syncNote}>Controls sync to everyone in the room</Text>
      {drift && drift.seconds > 0.5 && (
        <Text style={styles.driftNote}>~{drift.seconds.toFixed(1)}s drift</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#111',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#222',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  time: {
    color: '#aaa',
    fontSize: 11,
    minWidth: 42,
    textAlign: 'center',
  },
  sliderWrap: {
    flex: 1,
    marginHorizontal: 4,
  },
  slider: {
    width: '100%',
    height: 36,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 4,
  },
  mainBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#e94560',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainBtnText: {
    fontSize: 22,
    color: '#fff',
  },
  syncNote: {
    color: '#555',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
  },
  driftNote: {
    color: '#666',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 1,
  },
});
