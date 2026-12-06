const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// On web, react-native-webrtc tries to import Android-only modules
// that don't exist in react-native-web. Stub them out so the web
// bundle never tries to load the native module.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web') {
    // Stub the entire react-native-webrtc package on web —
    // useWebRTC.js already uses the browser's native WebRTC on web.
    if (moduleName === 'react-native-webrtc' || moduleName.startsWith('react-native-webrtc/')) {
      return { type: 'empty' };
    }
    // Stub missing react-native-web sub-paths
    if (
      moduleName === 'react-native-web/dist/exports/PermissionsAndroid' ||
      moduleName === 'react-native-web/dist/exports/ToastAndroid'
    ) {
      return { type: 'empty' };
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
