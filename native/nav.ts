import { createNavigationContainerRef, type NavigationProp } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ExerciseId, Mode } from "../shared/model";
import type { Feature } from "../shared/plans";
export type Routes = {
  Tabs: { screen?: "Home" | "Identities" | "Studio" | "Listen" } | undefined;
  EditIdentity: { id?: string; step?: number }; Identity: { id: string };
  NewScript: { identityId?: string | null; mode?: Mode; context?: string }; Script: { id: string }; Versions: { id: string };
  Record: { scriptId: string; paragraph?: number | null }; Take: { id: string }; Mix: { scriptId: string; sessionId?: string; takeIds?: string[] };
  Voice: undefined; Speak: { scriptId: string }; Plans: { feature?: Feature } | undefined;
  Player: undefined; Recording: { id: string }; Playlist: { id: string }; History: undefined;
  Routines: undefined; Routine: { id?: string; sessionId?: string }; Reflect: { id?: string; identityId?: string | null; sessionId?: string | null; practiceId?: string | null }; Reflections: { identityId?: string } | undefined;
  Mirror: { identityId?: string | null; scriptId?: string } | undefined; Mirroring: { exercise: ExerciseId; identityId: string | null; scriptId: string | null; about: string; sound: boolean }; Practice: { id: string };
  Settings: undefined; Account: undefined; Legal: { page: "privacy" | "terms" | "support" };
};
export type Props<K extends keyof Routes> = NativeStackScreenProps<Routes, K>;
export type Nav = NavigationProp<Routes>;
export const nav = createNavigationContainerRef<Routes>();
