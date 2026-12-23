/**
 * What an iOS app needs that native.json has no key for (FeltKit 0.6.13): the microphone text, background playback,
 * the icon and the launch screen. scripts/ios.mjs puts this file beside FeltKit's generated app.json; Expo reads
 * app.json first and passes it in as `config`, so FeltKit still owns identity, version and scheme.
 */
const { withEntitlementsPlist } = require("expo/config-plugins");
const native = "../../native";

// BECOME schedules reminders on the phone and receives no push messages, so it asks for no push entitlement.
const withoutPush = (config) => withEntitlementsPlist(config, (c) => { delete c.modResults["aps-environment"]; return c; });
// FeltKit declares "no non-exempt encryption" for every app. BECOME encrypts backups itself, so App Store Connect should ask.
const withoutAssumedAnswer = ({ ITSAppUsesNonExemptEncryption, ...infoPlist } = {}) => infoPlist;
const collected = (type) => ({ NSPrivacyCollectedDataType: type, NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"] });

module.exports = ({ config }) => ({
  ...config,
  orientation: "portrait",
  icon: `${native}/assets/icon.png`,
  ios: {
    ...config.ios,
    supportsTablet: false,
    infoPlist: withoutAssumedAnswer(config.ios?.infoPlist),
    // Only a build with a server has the optional account, and collects its identifier and encrypted text.
    privacyManifests: { NSPrivacyTracking: false, NSPrivacyTrackingDomains: [], NSPrivacyCollectedDataTypes: process.env.EXPO_PUBLIC_FELTKIT_URL ? [collected("NSPrivacyCollectedDataTypeUserID"), collected("NSPrivacyCollectedDataTypeOtherUserContent")] : [] },
  },
  plugins: [
    ...(config.plugins ?? []),
    ["expo-audio", {
      microphonePermission: "BECOME records your voice only when you press Record, so you can hear your own script. Recordings stay on this iPhone.",
      enableBackgroundPlayback: true,
      enableBackgroundRecording: false,
    }],
    ["expo-splash-screen", { image: `${native}/assets/splash.png`, imageWidth: 140, backgroundColor: "#F1EFEA", dark: { image: `${native}/assets/splash-dark.png`, backgroundColor: "#1B1D1C" } }],
    "expo-sharing",
    "expo-asset",
    "@react-native-community/datetimepicker",
    withoutPush,
  ],
});
