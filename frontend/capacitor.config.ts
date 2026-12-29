import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.parttimers.app',
  appName: 'Part-Timers',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true, // Allows connecting to local http://10.0.2.2:8000 during dev testing
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
