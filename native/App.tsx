import { Text, View } from "react-native";
import type { NativeAppProps } from "@feltdb/feltkit/native";

export default function App({ connection }: NativeAppProps) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text>BECOME {connection?.state}</Text>
    </View>
  );
}
