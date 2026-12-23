import { useRef, useState } from "react";
import { ScrollView, Text, TextInput, View, type TextInputProps } from "react-native";
import { Field } from "./ui/kit";
import type { NativeAppProps } from "@feltdb/feltkit/native";
const style = { fontSize: 17, lineHeight: 24, padding: 8, backgroundColor: "#ddd" };
const CASES: Array<[string, TextInputProps & { kit?: boolean }]> = [
  ["plain", {}], ["max", { maxLength: 60 }], ["line", { style }], ["both", { maxLength: 60, style }], ["next", { returnKeyType: "next" }], ["nocorrect", { autoCorrect: false, spellCheck: false }], ["kit", { kit: true, maxLength: 60, returnKeyType: "next" }],
];
function One({ name, props: { kit, ...props } }: { name: string; props: TextInputProps & { kit?: boolean } }) {
  const [v, set] = useState(""), n = useRef(0), sel = useRef(0), Input = kit ? Field : TextInput;
  return <View><Text testID={`js-${name}`} style={{ fontSize: 11 }}>{name}: {JSON.stringify(v)} events {n.current} sel {sel.current}</Text><Input testID={`in-${name}`} style={{ fontSize: 17, padding: 6, backgroundColor: "#eee" }} value={v} onChangeText={(t) => { n.current++; set(t); }} onSelectionChange={() => { sel.current++; }} {...props} /></View>;
}
export default function App(_: NativeAppProps) { return <ScrollView keyboardShouldPersistTaps="handled" style={{ paddingTop: 60 }}>{CASES.map(([name, props]) => <One key={name} name={name} props={props} />)}</ScrollView>; }
