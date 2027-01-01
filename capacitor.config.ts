import type { CapacitorConfig } from '@capacitor/cli';

// The app carries the whole site inside: Next's static export lands in `out/`
// and Capacitor serves it from https://localhost in the WebView.
const config: CapacitorConfig = {
  appId: 'com.mohamedatefdesign.sohba',
  appName: 'صُحبة',
  webDir: 'out',
  android: {
    allowMixedContent: false,
  },
  ios: {
    backgroundColor: '#0b0e08', // the page's own dark, so opening does not flash white
    handleApplicationNotifications: false, // SohbaKit's AdhanCenter answers them
  },
};

export default config;
