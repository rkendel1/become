/**
 * React Native's `Alert` for BECOME's code in the extension. In react-native-web `Alert.alert` does nothing, and BECOME
 * asks with it before anything that cannot be undone (native/ui/kit.tsx `confirm`). Here it is the browser's own
 * dialog: OK / Cancel when there is a choice, a notice otherwise.
 *
 * Expo's web build rewrites `import { Alert } from "react-native"` to this module's path
 * (babel-plugin-react-native-web), so the boundary is named per export: this one and linking.ts.
 */
type Choice = { text?: string; style?: "default" | "cancel" | "destructive"; onPress?: () => void };
const Alert = {
  alert(title: string, message?: string, buttons?: Choice[]) {
    const text = [title, message].filter(Boolean).join("\n\n");
    const actions = (buttons ?? []).filter((b) => b.style !== "cancel");
    if (actions.length === 0) { window.alert(text); buttons?.[0]?.onPress?.(); return; }
    // BECOME's confirmations have one action besides Cancel.
    if (window.confirm(text)) actions[actions.length - 1]!.onPress?.(); else buttons?.find((b) => b.style === "cancel")?.onPress?.();
  },
  prompt() { throw new Error("Alert.prompt is not available in the extension."); },
};
export default Alert;
