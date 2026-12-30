import type {CapacitorConfig} from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ridepulse.app',
  appName: 'RidePulse',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B0F15',
  },
  ios: {
    backgroundColor: '#0B0F15',
    contentInset: 'always',
  },
};

export default config;
