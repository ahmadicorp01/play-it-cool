import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.playitcool.game',
  appName: 'Play It Cool',
  webDir: 'dist',
  android: {
    backgroundColor: '#f5efe2',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
    allowNavigation: ['*.supabase.co', '*.supabase.in'],
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#2e1d13',
    },
  },
};

export default config;
