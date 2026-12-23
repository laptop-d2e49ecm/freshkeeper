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
};

export default config;
