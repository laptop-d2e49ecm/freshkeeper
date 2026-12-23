import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.freshkeeper.solo",
  appName: "鲜食管家",
  webDir: "out",
  backgroundColor: "#FAF7F2",
  android: {
    backgroundColor: "#FAF7F2",
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: "LIGHT",
      backgroundColor: "#FAF7F2",
    },
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: "#FAF7F2",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
  },
};

export default config;
