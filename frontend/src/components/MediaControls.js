import React, { useState } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';

// Web uses a native <input type="range">; mobile uses @react-native-community/slider if available,
// falling back to a touch-based bar so the app never crashes on missing native deps.
function SeekSlider({ value, maximumValue, onSlidingStart, onValueChange, onSlidingComplete }) {
  if (Platform.OS === 'web') {
    const pct = maximumValue > 0 ? (value / maximumValue) * 100 : 0;
    return (
      <input
        type="range"
        min={0}
        max={maximumValue}
        value={value}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          onSlidingStart(v);
          onValueChange(v);
          onSlidingComplete(v);
        }}
        style={{
          width: '100%', accentColor: '#e94560', cursor: 'pointer',
          height: 20, background: `linear-gradient(to right, #e94560 ${pct}%, #444 ${pct}%)`,
          borderRadius: 4, outline: 'none', border: 'none',
        }}
      />
    );
  }
  // Native: try react-native-community/slider, fall back to a simple bar
  try {
    const Slider = require('@react-native-community/slider').default;
    return (
      <Slider
        style={{ width: '100%', height: 36 }}
        minimumValue={0}
        maximumValue={maximumValue}
        value={value}
        minimumTrackTintColor="#e94560"
        maximumTrackTintColor="#444"
        thumbTintColor="#e94560"
        onSlidingStart={onSlidingStart}
        onValueChange={onValueChange}
        onSlidingComplete={onSlidingComplete}
      />
    );
  } catch {
    // Fallback: tappable progress bar
    const pct = maximumValue > 0 ? (value / maximumValue) * 100 : 0;
    return (
      <View style={{ height: 20, justifyContent: 'center' }}>
        <View style={{ height: 4, backgroundColor: '#444', borderRadius: 2, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: '100%', backgroundColor: '#e94560' }} />
        </View>
      </View>
    );
  }
}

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
          <SeekSlider
            value={seeking ? seekValue : currentTime}
            maximumValue={duration}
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
