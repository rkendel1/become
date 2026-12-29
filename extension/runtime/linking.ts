/**
 * React Native's `Linking` for BECOME's code in the extension: react-native-web's, except `openSettings()`. On the
 * iPhone that opens Settings for the app (after the microphone was refused). Here it opens Chrome's settings for this
 * extension, where its microphone and notification permissions are.
 */
import { Linking as WebLinking } from "react-native";

const Linking = Object.assign(Object.create(WebLinking) as typeof WebLinking, {
  openSettings: async () => { await chrome.tabs.create({ url: `chrome://settings/content/siteDetails?site=${encodeURIComponent(`chrome-extension://${chrome.runtime.id}`)}` }); },
});
export default Linking;
