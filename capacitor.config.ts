import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.worktimeot.app',
  appName: 'WorkTime OT',
  webDir: 'dist',
  server: {
    url: 'https://worktimeot.onrender.com',
    androidScheme: 'https',
    errorPath: 'offline.html',
    allowNavigation: ['worktimeot.onrender.com'],
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#2563EB',
    },
  },
};

export default config;
