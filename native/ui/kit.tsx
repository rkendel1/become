/** The few pieces every screen is made of. */
import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { AccessibilityInfo, ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text as RNText, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import Slider from "@react-native-community/slider";
import * as Haptics from "expo-haptics";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line } from "react-native-svg";
import { SERIF, useTheme } from "./theme";

export type Icon = Extract<SymbolViewProps["name"], string>;
const SIZES = { display: [34, 41, true], title: [27, 34, true], heading: [20, 26, true], read: [21, 33, true], body: [17, 24, false], strong: [17, 24, false], note: [15, 21, false], small: [13, 18, false] } as const;
type Size = keyof typeof SIZES;
export function Text({ size = "body", tone = "ink", style, ...props }: TextProps & { size?: Size; tone?: "ink" | "soft" | "faint" | "voice" | "moss" | "danger" | "onInk" }) {
  const c = useTheme(), [fontSize, lineHeight, serif] = SIZES[size];
  const heading = size === "display" || size === "title" || size === "heading";
  return <RNText accessibilityRole={heading ? "header" : undefined} maxFontSizeMultiplier={heading ? 1.8 : 2.6} {...props} style={[{ fontSize, lineHeight, color: c[tone], ...(serif ? { fontFamily: SERIF } : {}), ...(size === "strong" ? { fontWeight: "600" as const } : {}), ...(heading ? { fontWeight: "500" as const, letterSpacing: -0.3 } : {}) }, style]} />;
}
export function Symbol({ name, size = 20, color }: { name: Icon; size?: number; color?: string }) {
  const c = useTheme();
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><SymbolView name={name} size={size} tintColor={color ?? c.ink} resizeMode="scaleAspectFit" style={{ width: size, height: size }} /></View>;
}

/** Tabs leave their own room at the top; pushed screens have a navigation bar. */
export const InTab = createContext(false);
export function Screen({ children, footer, scroll = true, style }: { children: ReactNode; footer?: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useTheme(), inset = useSafeAreaInsets(), tab = useContext(InTab);
  const pad: ViewStyle = { paddingHorizontal: 20, paddingTop: tab ? inset.top + 12 : 12, paddingBottom: footer ? 20 : inset.bottom + (tab ? 110 : 32), gap: 14 };
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={tab ? 0 : inset.top + 44} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? <ScrollView keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="never" contentContainerStyle={[pad, style]}>{children}</ScrollView> : <View style={[pad, { flex: 1 }, style]}>{children}</View>}
      {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(inset.bottom, 16), gap: 8, backgroundColor: c.bg }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function Button({ title, onPress, kind = "primary", icon, disabled, busy, testID, hint }: { title: string; onPress(): unknown; kind?: "primary" | "voice" | "secondary" | "quiet" | "danger"; icon?: Icon; disabled?: boolean; busy?: boolean; testID?: string; hint?: string }) {
  const c = useTheme();
  const [bg, fg] = { primary: [c.ink, c.onInk], voice: [c.voice, c.dark ? "#1B1D1C" : "#FFFFFF"], secondary: [c.card, c.ink], quiet: ["transparent", c.moss], danger: ["transparent", c.danger] }[kind] as [string, string];
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint} accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }} disabled={disabled || busy} onPress={() => void onPress()}
      style={({ pressed }) => ({ minHeight: kind === "quiet" || kind === "danger" ? 44 : 54, borderRadius: 27, paddingHorizontal: 22, paddingVertical: 10, backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", ...(kind === "secondary" ? { borderWidth: 1, borderColor: c.line } : {}) })}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Symbol name={icon} size={19} color={fg} /> : null}
      <RNText maxFontSizeMultiplier={1.8} style={{ color: fg, fontSize: 17, fontWeight: "600", textAlign: "center", flexShrink: 1 }}>{title}</RNText>
    </Pressable>
  );
}
export function IconButton({ icon, label, onPress, size = 22, color, disabled, selected, testID }: { icon: Icon; label: string; onPress(): unknown; size?: number; color?: string; disabled?: boolean; selected?: boolean; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled} hitSlop={6} onPress={() => void onPress()} style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.35 : pressed ? 0.5 : 1 })}><Symbol name={icon} size={size} color={color} /></Pressable>;
}
export function Card({ children, style, onPress, label, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => unknown; label?: string; testID?: string }) {
  const c = useTheme(), base: ViewStyle = { backgroundColor: c.card, borderRadius: 20, padding: 18, gap: 8 };
  return onPress ? <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={() => void onPress()} style={({ pressed }) => [base, style, pressed ? { opacity: 0.75 } : null]}>{children}</Pressable> : <View testID={testID} style={[base, style]}>{children}</View>;
}
export function Section({ title, children, action, onAction }: { title: string; children: ReactNode; action?: string; onAction?: () => unknown }) {
  return <View style={{ gap: 10, marginTop: 14 }}><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 30, gap: 12 }}><Text size="heading" style={{ flexShrink: 1 }}>{title}</Text>{action ? <Pressable accessibilityRole="button" accessibilityLabel={`${action}, ${title}`} hitSlop={12} onPress={() => void onAction?.()}><Text size="note" tone="moss" style={{ fontWeight: "600" }}>{action}</Text></Pressable> : null}</View>{children}</View>;
}
export function Group({ children }: { children: ReactNode }) {
  const c = useTheme(), items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return <View style={{ backgroundColor: c.card, borderRadius: 20, overflow: "hidden" }}>{items.map((item, i) => <View key={(item as { key?: string }).key ?? i} style={i ? { borderTopWidth: 0.5, borderTopColor: c.line } : null}>{item as ReactNode}</View>)}</View>;
}
export function Row({ title, detail, icon, left, right, onPress, tone = "ink", chevron = Boolean(onPress), selected, testID }: { title: string; detail?: string | undefined; icon?: Icon; left?: ReactNode; right?: ReactNode; onPress?: () => unknown; tone?: "ink" | "danger" | "moss"; chevron?: boolean; selected?: boolean; testID?: string }) {
  const c = useTheme();
  const main = <>{left ?? (icon ? <Symbol name={icon} color={tone === "ink" ? c.moss : c[tone]} /> : null)}<View style={{ flex: 1, gap: 2 }}><Text tone={tone} numberOfLines={2}>{title}</Text>{detail ? <Text size="small" tone="soft" numberOfLines={3}>{detail}</Text> : null}</View></>;
  const inner: ViewStyle = { flex: 1, minHeight: 56, paddingLeft: 16, paddingRight: right ? 4 : 16, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 14 };
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {onPress ? <Pressable testID={testID} accessibilityRole="button" accessibilityState={selected === undefined ? {} : { selected }} accessibilityLabel={detail ? `${title}. ${detail}` : title} onPress={() => void onPress()} style={({ pressed }) => [inner, pressed ? { backgroundColor: c.line } : null]}>{main}{chevron && !right ? <Symbol name="chevron.right" size={13} color={c.faint} /> : null}</Pressable> : <View accessible={!right} testID={testID} style={inner}>{main}</View>}
      {right ? <View style={{ paddingRight: 12 }}>{right}</View> : null}
    </View>
  );
}
export function Field({ label, hint, style, minHeight, ...props }: TextInputProps & { label?: string; hint?: string; minHeight?: number }) {
  // iOS has been seen to show typed text without reporting it. What the field holds when it is left is what was meant.
  const c = useTheme(), told = useRef(props.value), tell = (text: string) => { told.current = text; props.onChangeText?.(text); };
  return <View style={{ gap: 8 }}>{label ? <Text size="note" tone="soft">{label}</Text> : null}<TextInput accessibilityLabel={label ?? props.placeholder} placeholderTextColor={c.faint} maxFontSizeMultiplier={2.4} selectionColor={c.voice} {...props} onChangeText={tell} onEndEditing={(e) => { if (e.nativeEvent.text !== told.current) tell(e.nativeEvent.text); props.onEndEditing?.(e); }} style={[{ backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, fontSize: 17, lineHeight: 24, color: c.ink }, props.multiline ? { minHeight: minHeight ?? 110, textAlignVertical: "top" as const } : null, style as TextStyle]} />{hint ? <Text size="small" tone="soft">{hint}</Text> : null}</View>;
}
export function Chips<T extends string | number>({ options, value, onChange, label }: { options: ReadonlyArray<{ id: NoInfer<T>; name: string }>; value: T | readonly T[]; onChange(id: NoInfer<T>): void; label: string }) {
  const c = useTheme(), many = Array.isArray(value), on = (id: T) => (many ? (value as readonly T[]).includes(id) : value === id);
  return <View accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{options.map((o) => <Pressable key={o.id} testID={`chip-${o.id}`} accessibilityRole={many ? "checkbox" : "radio"} accessibilityLabel={o.name} accessibilityState={many ? { checked: on(o.id) } : { selected: on(o.id) }} onPress={() => { void Haptics.selectionAsync(); onChange(o.id); }} style={{ minHeight: 44, paddingHorizontal: 16, paddingVertical: 8, justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: on(o.id) ? c.moss : c.line, backgroundColor: on(o.id) ? c.mossSoft : c.card }}><Text size="note" tone={on(o.id) ? "moss" : "ink"} style={on(o.id) ? { fontWeight: "600" } : null}>{o.name}</Text></Pressable>)}</View>;
}
export function Range({ label, value, onChange, onDone, min = 0, max = 1, step = 0, show, tint, testID }: { label: string; value: number; onChange(v: number): void; onDone?: (v: number) => void; min?: number; max?: number; step?: number; show(v: number): string; tint?: string; testID?: string }) {
  const c = useTheme();
  return <View style={{ gap: 2 }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}><Text testID={testID ? `${testID}-label` : undefined} size="note" style={{ flexShrink: 1 }}>{label}</Text><Text size="note" tone="soft" style={{ fontVariant: ["tabular-nums"] }}>{show(value)}</Text></View><Slider testID={testID} accessibilityLabel={label} accessibilityValue={{ text: show(value) }} style={{ height: 40 }} minimumValue={min} maximumValue={max} step={step} value={value} onValueChange={onChange} onSlidingComplete={onDone} minimumTrackTintColor={tint ?? c.moss} maximumTrackTintColor={c.line} thumbTintColor={c.dark ? "#EDEAE3" : "#FFFFFF"} /></View>;
}
export function Notice({ children, tone = "moss", icon = "info.circle" }: { children: string; tone?: "moss" | "danger" | "voice"; icon?: Icon }) {
  const c = useTheme();
  return <View accessible accessibilityRole={tone === "danger" ? "alert" : undefined} accessibilityLabel={children} style={{ flexDirection: "row", gap: 12, backgroundColor: tone === "voice" ? c.voiceSoft : tone === "moss" ? c.mossSoft : c.card, borderRadius: 16, padding: 14, ...(tone === "danger" ? { borderWidth: 1, borderColor: c.danger } : {}) }}><Symbol name={tone === "danger" ? "exclamationmark.circle" : icon} color={c[tone]} /><Text size="note" style={{ flex: 1 }}>{children}</Text></View>;
}
export function Empty({ title, line, action, onAction, testID }: { title: string; line: string; action?: string; onAction?: () => unknown; testID?: string }) {
  return <View style={{ alignItems: "center", gap: 14, paddingVertical: 40, paddingHorizontal: 12 }}><Voiceprint seed={title} size={120} /><Text size="heading" style={{ textAlign: "center" }}>{title}</Text><Text tone="soft" style={{ textAlign: "center" }}>{line}</Text>{action ? <Button testID={testID} title={action} onPress={() => onAction?.()} /> : null}</View>;
}

/** A recording's shape. `from`/`to` mark the kept part, `at` how far it has played (all 0-1). */
export function Waveform({ peaks, height = 64, from = 0, to = 1, at = 1 }: { peaks: number[]; height?: number; from?: number; to?: number; at?: number }) {
  const c = useTheme(), n = Math.max(peaks.length, 1);
  return <View accessibilityElementsHidden style={{ height }}><Svg width="100%" height={height} viewBox={`0 0 ${n * 4} ${height}`} preserveAspectRatio="none">{peaks.map((p, i) => { const x = (i + 0.5) / n, h = Math.max(3, p * (height - 4)), kept = x >= from && x <= to; return <Line key={i} x1={i * 4 + 2} x2={i * 4 + 2} y1={(height - h) / 2} y2={(height + h) / 2} stroke={!kept ? c.line : x <= at ? c.voice : c.faint} strokeWidth={2} strokeLinecap="round" />; })}</Svg></View>;
}
/** Artwork made from the voice itself: the recording's own shape, turned around a circle. Without one, a quiet ring from the name. */
export function Voiceprint({ peaks, seed = "", size = 160, at = 1 }: { peaks?: number[] | undefined; seed?: string; size?: number; at?: number }) {
  const c = useTheme(), n = size < 60 ? 40 : size < 100 ? 60 : 96, r = size / 2, inner = r * 0.46;
  let h = 7; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const heights = peaks?.length ? Array.from({ length: n }, (_, i) => peaks[Math.floor((i / n) * peaks.length)] ?? 0) : Array.from({ length: n }, (_, i) => 0.28 + 0.16 * Math.sin((i / n) * Math.PI * 2 * (3 + (h % 4)) + h) + 0.1 * Math.sin((i / n) * Math.PI * 2 * (7 + (h % 5))));
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Svg width={size} height={size}>{heights.map((p, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2, len = inner + Math.max(0.05, Math.min(1, p)) * (r - inner - 2); return <Line key={i} x1={r + Math.cos(a) * inner} y1={r + Math.sin(a) * inner} x2={r + Math.cos(a) * len} y2={r + Math.sin(a) * len} stroke={!peaks?.length ? c.moss : i / n <= at ? c.voice : c.line} strokeOpacity={peaks?.length ? 1 : 0.55} strokeWidth={Math.max(1.4, size / 90)} strokeLinecap="round" />; })}</Svg></View>;
}

export function useReducedMotion() { const [on, set] = useState(false); useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(set); const s = AccessibilityInfo.addEventListener("reduceMotionChanged", set); return () => s.remove(); }, []); return on; }
export const done = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
export const tick = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
export const said = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");
/** Ask before anything that cannot be undone. */
export const confirm = (title: string, message: string, action: string, go: () => unknown) => Alert.alert(title, message, [{ text: "Cancel", style: "cancel" }, { text: action, style: "destructive", onPress: () => { void Promise.resolve().then(go).catch((e) => Alert.alert("That did not work", said(e))); } }]);
export type RowProps = ComponentProps<typeof Row>;
