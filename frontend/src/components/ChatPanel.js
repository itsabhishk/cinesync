import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

export function ChatPanel({ messages, onSend, username }) {
  const [text, setText] = useState('');
  const listRef = useRef(null);

  function send() {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setText('');
  }

  function renderItem({ item }) {
    if (item.system) {
      return (
        <View style={styles.systemRow}>
          <Text style={styles.systemText}>{item.message}</Text>
        </View>
      );
    }
    const isMe = item.username === username;
    return (
      <View style={[styles.msgRow, isMe && styles.msgRowMe]}>
        {!isMe && <Text style={styles.msgUser}>{item.username}</Text>}
        <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleOther]}>
          <Text style={styles.msgText}>{item.message}</Text>
        </View>
        <Text style={styles.msgTime}>
          {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.header}>Chat</Text>
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(_, i) => String(i)}
        renderItem={renderItem}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={styles.list}
      />
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder="Message…"
          placeholderTextColor="#555"
          onSubmitEditing={send}
          returnKeyType="send"
          blurOnSubmit={false}
          maxLength={500}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={send}>
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d0d0d',
    borderLeftWidth: 1,
    borderLeftColor: '#222',
  },
  header: {
    color: '#e94560',
    fontWeight: 'bold',
    fontSize: 14,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  list: {
    padding: 8,
  },
  systemRow: {
    alignItems: 'center',
    marginVertical: 4,
  },
  systemText: {
    color: '#555',
    fontSize: 11,
    fontStyle: 'italic',
  },
  msgRow: {
    marginVertical: 3,
    alignItems: 'flex-start',
  },
  msgRowMe: {
    alignItems: 'flex-end',
  },
  msgUser: {
    color: '#e94560',
    fontSize: 10,
    marginBottom: 2,
    marginLeft: 4,
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bubbleOther: {
    backgroundColor: '#1a1a2e',
  },
  bubbleMe: {
    backgroundColor: '#e94560',
  },
  msgText: {
    color: '#fff',
    fontSize: 13,
  },
  msgTime: {
    color: '#444',
    fontSize: 9,
    marginTop: 2,
    marginHorizontal: 4,
  },
  inputRow: {
    flexDirection: 'row',
    padding: 8,
    borderTopWidth: 1,
    borderTopColor: '#222',
  },
  input: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    color: '#fff',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
  },
  sendBtn: {
    marginLeft: 8,
    backgroundColor: '#e94560',
    borderRadius: 20,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  sendText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13,
  },
});
