import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createNativeBottomTabNavigator } from "@react-navigation/bottom-tabs/unstable";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { NativeAppProps } from "@feltdb/feltkit/native";
import { db, openStore, setDamagedAside } from "./lib/db";
import { backUpWhenLeaving, INSTANCE } from "./lib/account";
import { doneRecording } from "./lib/studio";
import { onReminderTapped } from "./lib/reminders";
import { play } from "./lib/player";
import { nav, type Routes } from "./nav";
import { Button, confirm, said, Screen, Text, Voiceprint } from "./ui/kit";
import { SERIF, useTheme } from "./ui/theme";
import { Home, Identities, Listen, Studio } from "./screens/tabs";
import { EditIdentity, IdentityDetail } from "./screens/identity";
import { NewScript, Script, Versions } from "./screens/script";
import { Mix, Record, Take } from "./screens/studio";
import { History, Player, Playlist, Recording, Routine, Routines } from "./screens/listen";
import { Mirror, Mirroring, Practice } from "./screens/mirror";
import { Plans } from "./screens/plans";
import { Speak, Voice } from "./screens/voice";
import { watchPlans } from "./lib/plans";
import { Account, Legal, Reflect, Reflections, Settings } from "./screens/you";

const Stack = createNativeStackNavigator<Routes>();
const Tab = createNativeBottomTabNavigator();
function Tabs() {
  const c = useTheme(), icon = (name: string, on = `${name}.fill`) => ({ focused }: { focused: boolean }) => ({ type: "sfSymbol" as const, name: (focused ? on : name) as "house" });
  return (
    <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: c.moss, overrideScrollViewContentInsetAdjustmentBehavior: false }}>
      <Tab.Screen name="Home" component={Home} options={{ tabBarIcon: icon("house") }} />
      <Tab.Screen name="Identities" component={Identities} options={{ tabBarIcon: icon("person.crop.circle") }} />
      <Tab.Screen name="Studio" component={Studio} options={{ tabBarIcon: icon("mic") }} />
      <Tab.Screen name="Listen" component={Listen} options={{ tabBarIcon: icon("headphones", "headphones") }} />
    </Tab.Navigator>
  );
}

function Shell() {
  const c = useTheme(), base = c.dark ? DarkTheme : DefaultTheme;
  useEffect(watchPlans, []);
  useEffect(() => (INSTANCE ? backUpWhenLeaving() : undefined), []);
  return (
    <NavigationContainer ref={nav} onReady={() => onReminderTapped((id) => { const session = db().get("session", db().get("routine", id)?.sessionId); if (session) { void play(session); nav.navigate("Player"); } else nav.navigate("Tabs", { screen: "Listen" }); })} theme={{ ...base, colors: { ...base.colors, primary: c.moss, background: c.bg, card: c.bg, text: c.ink, border: c.line } }}>
      <Stack.Navigator screenOptions={{ headerTintColor: c.moss, headerShadowVisible: false, headerStyle: { backgroundColor: c.bg }, headerTitleStyle: { color: c.ink, fontFamily: SERIF }, headerBackButtonDisplayMode: "minimal", title: "" }}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen name="EditIdentity" component={EditIdentity} />
        <Stack.Screen name="Identity" component={IdentityDetail} />
        <Stack.Screen name="NewScript" component={NewScript} />
        <Stack.Screen name="Script" component={Script} />
        <Stack.Screen name="Versions" component={Versions} options={{ title: "Earlier versions" }} />
        <Stack.Screen name="Record" component={Record} />
        <Stack.Screen name="Take" component={Take} options={{ title: "Voice recording" }} />
        <Stack.Screen name="Mix" component={Mix} options={{ title: "Make a recording" }} />
        <Stack.Screen name="Voice" component={Voice} />
        <Stack.Screen name="Speak" component={Speak} />
        <Stack.Screen name="Plans" component={Plans} options={{ title: "Plans" }} />
        <Stack.Screen name="Player" component={Player} options={{ headerShown: false, presentation: "fullScreenModal" }} />
        <Stack.Screen name="Recording" component={Recording} />
        <Stack.Screen name="Playlist" component={Playlist} options={{ title: "Playlist" }} />
        <Stack.Screen name="History" component={History} options={{ title: "History" }} />
        <Stack.Screen name="Routines" component={Routines} options={{ title: "Routines" }} />
        <Stack.Screen name="Routine" component={Routine} options={{ title: "Routine" }} />
        <Stack.Screen name="Reflect" component={Reflect} options={{ title: "Reflect" }} />
        <Stack.Screen name="Reflections" component={Reflections} options={{ title: "Reflections" }} />
        <Stack.Screen name="Mirror" component={Mirror} options={{ title: "Mirror" }} />
        <Stack.Screen name="Mirroring" component={Mirroring} options={{ headerShown: false, presentation: "fullScreenModal", gestureEnabled: false, statusBarStyle: "light" }} />
        <Stack.Screen name="Practice" component={Practice} options={{ title: "Practice" }} />
        <Stack.Screen name="Settings" component={Settings} options={{ title: "Settings" }} />
        <Stack.Screen name="Account" component={Account} options={{ title: "Account" }} />
        <Stack.Screen name="Legal" component={Legal} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

/** FeltKit's native host renders this at once, connected or not. BECOME needs only what is on the phone. */
export default function App(_: NativeAppProps) {
  const c = useTheme(), [state, set] = useState<"opening" | "open" | string>("opening");
  const open = () => { set("opening"); openStore().then(() => { set("open"); void doneRecording().catch(() => undefined); }, (e: unknown) => set(said(e))); };
  useEffect(open, []);
  return (
    <SafeAreaProvider>
      {state === "open" ? <Shell /> : state === "opening" ? <View style={{ flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={c.moss} /></View> : (
        <Screen scroll={false} style={{ justifyContent: "center" }}>
          <Voiceprint size={120} seed="become" />
          <Text size="title">BECOME could not open what it has saved</Text>
          <Text tone="soft">Nothing was changed or deleted. Closing the app and opening it again may be enough.</Text>
          <Text size="small" tone="faint">{state}</Text>
          <Button title="Try again" onPress={open} />
          <Button kind="danger" title="Set it aside and start over" onPress={() => confirm("Start over?", "BECOME will open empty. The damaged files and your voice recordings stay in its folder on this iPhone until you choose Delete everything.", "Start over", () => { setDamagedAside(); open(); })} />
        </Screen>
      )}
    </SafeAreaProvider>
  );
}
