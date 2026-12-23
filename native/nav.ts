import { createNavigationContainerRef, type NavigationProp } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { Mode } from "../shared/model";
export type Routes = {
  Tabs: { screen?: "Home" | "Identities" | "Studio" | "Listen" } | undefined;
  EditIdentity: { id?: string; step?: number }; Identity: { id: string };
  NewScript: { identityId?: string | null; mode?: Mode; context?: string }; Script: { id: string }; Versions: { id: string };
  Record: { scriptId: string; paragraph?: number | null }; Take: { id: string }; Mix: { scriptId: string; sessionId?: string };
  Player: undefined; Recording: { id: string }; Playlist: { id: string }; History: undefined;
  Routines: undefined; Routine: { id?: string; sessionId?: string }; Reflect: { id?: string; identityId?: string | null; sessionId?: string | null }; Reflections: { identityId?: string } | undefined;
  Settings: undefined; Account: undefined; Legal: { page: "privacy" | "terms" | "support" };
};
export type Props<K extends keyof Routes> = NativeStackScreenProps<Routes, K>;
export type Nav = NavigationProp<Routes>;
export const nav = createNavigationContainerRef<Routes>();
