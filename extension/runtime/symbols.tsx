/**
 * expo-symbols draws SF Symbols on iOS. On the web it draws Material Symbols (the font it bundles), but only for a name
 * given as `{ web: … }`; an SF name alone draws nothing. BECOME names SF Symbols, so the extension gives each one the
 * Material symbol nearest in meaning. This table lists every symbol BECOME uses; an unknown name draws a dot, never
 * an empty space, so a missing entry is visible.
 */
import { SymbolView as Real, type SymbolViewProps } from "expo-symbols";

export * from "expo-symbols";

const MATERIAL: Record<string, string> = {
  house: "home", "person.crop.circle": "account_circle", mic: "mic", headphones: "headphones",
  "arrow.triangle.2.circlepath": "sync", "arrow.up": "arrow_upward", bell: "notifications", "bell.slash": "notifications_off",
  checkmark: "check", "checkmark.circle": "check_circle", "chevron.down": "expand_more", "chevron.left": "chevron_left", "chevron.right": "chevron_right",
  clock: "schedule", "clock.arrow.circlepath": "history", "doc.plaintext": "description", "doc.text": "article", ear: "hearing",
  ellipsis: "more_horiz", "exclamationmark.circle": "error", gearshape: "settings", "gobackward.15": "replay", "goforward.15": "forward_media",
  "hand.raised": "pan_tool", heart: "favorite", "info.circle": "info", lightbulb: "lightbulb", "lock.icloud": "cloud_lock", "minus.circle": "remove_circle",
  "music.note.list": "queue_music", pause: "pause", "pause.circle": "pause_circle", "person.badge.plus": "person_add", play: "play_arrow",
  "play.circle": "play_circle", plus: "add", "plus.circle": "add_circle", "questionmark.circle": "help", "slider.horizontal.3": "tune",
  "square.and.arrow.up": "ios_share", "square.and.pencil": "edit_square", "text.quote": "format_quote", trash: "delete", waveform: "graphic_eq",
};
export function material(name: string) { return MATERIAL[name] ?? MATERIAL[name.replace(/\.fill$/, "")] ?? "fiber_manual_record"; }

export function SymbolView({ name, ...props }: SymbolViewProps) {
  const web = typeof name === "string" ? material(name) : name;
  return <Real {...props} name={(typeof web === "string" ? { ios: name, android: web, web } : web) as SymbolViewProps["name"]} />;
}
