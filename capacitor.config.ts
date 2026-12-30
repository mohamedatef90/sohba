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
};

export default config;
