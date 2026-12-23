/**
 * What an iOS app needs that native.json has no key for (FeltKit 0.6.13): the microphone text, background playback,
 * the icon and the launch screen. scripts/ios.mjs puts this file beside FeltKit's generated app.json; Expo reads
 * app.json first and passes it in as `config`, so FeltKit still owns identity, version and scheme.
 */
const native = "../../native";

module.exports = ({ config }) => ({
  ...config,
  orientation: "portrait",
  icon: `${native}/assets/icon.png`,
  ios: {
    ...config.ios,
    supportsTablet: false,
    privacyManifests: { NSPrivacyTracking: false, NSPrivacyTrackingDomains: [], NSPrivacyCollectedDataTypes: [] },
  },
  plugins: [
    ...(config.plugins ?? []),
    ["expo-audio", {
      microphonePermission: "BECOME records your voice only when you press Record, so you can hear your own script. Recordings stay on this iPhone.",
      enableBackgroundPlayback: true,
      enableBackgroundRecording: false,
    }],
    ["expo-splash-screen", { image: `${native}/assets/splash.png`, imageWidth: 140, backgroundColor: "#F1EFEA", dark: { image: `${native}/assets/splash-dark.png`, backgroundColor: "#1B1D1C" } }],
    "expo-sqlite",
    "expo-sharing",
    "expo-asset",
    "@react-native-community/datetimepicker",
  ],
});
