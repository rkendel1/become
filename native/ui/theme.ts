import { useColorScheme } from "react-native";
const light = { dark: false, bg: "#F1EFEA", card: "#FBFAF7", ink: "#1F2322", soft: "#5B605C", faint: "#8A8E88", line: "#DEDAD1", voice: "#A57A2E", voiceSoft: "#EADFC8", moss: "#47614F", mossSoft: "#DDE5DC", danger: "#A23B2E", onInk: "#FBFAF7" };
const dark: typeof light = { dark: true, bg: "#1B1D1C", card: "#262927", ink: "#EDEAE3", soft: "#B4B5AE", faint: "#858881", line: "#373B38", voice: "#D3AC68", voiceSoft: "#40382A", moss: "#A3BCA8", mossSoft: "#2C372F", danger: "#E28A7C", onInk: "#1B1D1C" };
export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);
export const SERIF = "ui-serif";
