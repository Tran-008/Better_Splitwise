import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.bettersplitwise.squad',
  appName: 'Better Splitwise',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0B0F17',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#0B0F17',
  },
};

export default config;
