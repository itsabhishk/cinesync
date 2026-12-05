import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { createRoom, checkRoom } from '../utils/api';

export function HomeScreen({ navigation }) {
  const [joinCode, setJoinCode] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleCreate() {
    if (!username.trim()) {
      Alert.alert('Enter a username first');
      return;
    }
    try {
      setLoading(true);
      const { roomCode } = await createRoom();
      navigation.navigate('Room', { roomCode, username: username.trim() });
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin() {
    const code = joinCode.trim().toUpperCase();
    if (!username.trim()) {
      Alert.alert('Enter a username first');
      return;
    }
    if (code.length !== 6) {
      Alert.alert('Room code must be 6 characters');
      return;
    }
    try {
      setLoading(true);
      const { exists } = await checkRoom(code);
      if (!exists) {
        Alert.alert('Room not found', 'Check the code and try again.');
        return;
      }
      navigation.navigate('Room', { roomCode: code, username: username.trim() });
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inner}>
        <Text style={styles.logo}>🎬</Text>
        <Text style={styles.title}>CineSync</Text>
        <Text style={styles.subtitle}>Watch together, anywhere</Text>

        <TextInput
          style={styles.input}
          placeholder="Your name"
          placeholderTextColor="#555"
          value={username}
          onChangeText={setUsername}
          maxLength={24}
          autoCorrect={false}
        />

        <TouchableOpacity style={styles.primaryBtn} onPress={handleCreate} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryBtnText}>Create Room</Text>
          )}
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        <TextInput
          style={styles.input}
          placeholder="Room code (6 chars)"
          placeholderTextColor="#555"
          value={joinCode}
          onChangeText={(t) => setJoinCode(t.toUpperCase())}
          maxLength={6}
          autoCapitalize="characters"
          autoCorrect={false}
        />

        <TouchableOpacity style={styles.secondaryBtn} onPress={handleJoin} disabled={loading}>
          <Text style={styles.secondaryBtnText}>Join Room</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d0d0d',
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  logo: {
    fontSize: 64,
    marginBottom: 8,
  },
  title: {
    color: '#e94560',
    fontSize: 36,
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  subtitle: {
    color: '#555',
    fontSize: 14,
    marginBottom: 40,
    marginTop: 4,
  },
  input: {
    width: '100%',
    backgroundColor: '#1a1a2e',
    color: '#fff',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#e94560',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 16,
  },
  primaryBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#222',
  },
  dividerText: {
    color: '#444',
    marginHorizontal: 12,
    fontSize: 13,
  },
  secondaryBtn: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#e94560',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#e94560',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
