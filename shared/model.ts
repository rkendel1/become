/** What BECOME keeps. Everything here lives on the phone; only the optional backup ever leaves it, encrypted. */
export interface Doc { id: string; created: number; updated: number }

export interface Identity extends Doc {
  name: string;
  description: string;
  traits: string[];
  /** One thought per line, in the person's own words. */
  behaviors: string;
  challenges: string;
  beliefs: string;
  feelings: string;
  situations: string;
  motivations: string;
  /** Words and phrases that sound like them. */
  language: string;
}

export type Mode = "identity" | "confidence" | "performance" | "reflection";
export const MODES: Record<Mode, { name: string; line: string; ask?: string; hint?: string }> = {
  identity: { name: "Identity", line: "Who I am becoming" },
  confidence: { name: "Confidence", line: "How I show up when it is hard" },
  performance: { name: "Performance", line: "Getting ready for something specific", ask: "What are you preparing for?", hint: "the board presentation on Thursday" },
  reflection: { name: "Reflection", line: "Keeping what experience taught me", ask: "What happened, and what did you do?", hint: "I slowed down before answering the client" },
};
export const MINUTES = [3, 5, 10, 15] as const;

export interface Script extends Doc { title: string; identityId: string | null; mode: Mode; minutes: number; body: string; /** What it was written for, and how many drafts were tried. */ context?: string; drafts?: number }
/** An earlier text of a script, kept when it is replaced. */
export interface Version extends Doc { scriptId: string; body: string }

export interface Take extends Doc {
  scriptId: string;
  name: string;
  /** The paragraph it reads, or null when it reads the whole script. */
  paragraph: number | null;
  /** File name in the app's audio folder (never a full path: iOS moves the folder). */
  file: string;
  seconds: number;
  /** Kept part, in seconds. The recording itself is never cut. */
  start: number;
  end: number;
  /** What brings this voice to a comfortable level. */
  gain: number;
  peaks: number[];
  /** Absent for a recording. For speech an AI voice made: that voice, or null once the voice was deleted. */
  madeWith?: string | null;
  /** The words it said, so a paragraph changed since is known to need saying again. */
  words?: string;
}
/** Words said by the person's AI voice, not recorded. Shown wherever it can be heard. */
export const generated = (take: Pick<Take, "madeWith">) => take.madeWith !== undefined;

/** Someone's own voice, learned on this iPhone from a sample they read aloud. Not in BECOME's backup, and never sent anywhere by it. */
export interface Voice extends Doc {
  /** The sample they read, or null when they chose not to keep it. */
  file: string | null;
  /** What the model learned from it. */
  model: string;
  frames: number;
  /** When they agreed, and to which words. */
  agreed: number; statement: string;
}

export type AmbienceId = "none" | "still" | "air" | "shore" | "rain" | "low";
export const AMBIENCES: Array<{ id: AmbienceId; name: string; kind: string }> = [
  { id: "none", name: "Silence", kind: "Only your voice" },
  { id: "still", name: "Still", kind: "Calm" },
  { id: "air", name: "Air", kind: "Gentle ambient" },
  { id: "shore", name: "Shore", kind: "Nature" },
  { id: "rain", name: "Rain", kind: "Nature" },
  { id: "low", name: "Low room", kind: "Focus" },
];

export interface Mix { ambience: AmbienceId; voice: number; background: number; pause: number; fade: number; rounds: number }
export const DEFAULT_MIX: Mix = { ambience: "still", voice: 1, background: 0.35, pause: 3, fade: 4, rounds: 1 };

/** A finished recording: one file that plays anywhere, with what it was made from. */
export interface Session extends Doc {
  title: string;
  scriptId: string;
  identityId: string | null;
  takeIds: string[];
  mix: Mix;
  file: string;
  seconds: number;
  peaks: number[];
  /** Whether any of it was said by the AI voice. */
  generated?: boolean;
  favorite: boolean;
}
export interface Playlist extends Doc { name: string; sessionIds: string[] }
export interface Play extends Doc { sessionId: string; seconds: number; completed: boolean }
export interface Routine extends Doc { name: string; sessionId: string | null; /** 1 = Sunday … 7 = Saturday, as iOS counts. */ days: number[]; hour: number; minute: number; enabled: boolean; notificationIds: string[] }
export type ExerciseId = "rehearsal" | "confidence" | "introduction" | "conversation" | "leadership" | "commitment";
/** One time in front of the mirror. There is never a picture or a video; sound only when the person asked to record. */
export interface Practice extends Doc {
  exercise: ExerciseId; title: string; identityId: string | null; scriptId: string | null;
  seconds: number;
  file: string | null;
  /** Seconds with a voice in them, and words a minute when that can be measured (shared/mirror.ts). Null without sound. */
  spoken: number | null; pace: number | null; peaks: number[];
}
export interface Reflection extends Doc { identityId: string | null; sessionId: string | null; practiceId?: string | null; answers: Partial<Record<QuestionId, string>> }

export const QUESTIONS = [
  { id: "where", text: "Where did I show this quality today?" },
  { id: "challenge", text: "What situation challenged me?" },
  { id: "different", text: "What did I do differently?" },
  { id: "reinforce", text: "What do I want to reinforce?" },
  { id: "change", text: "What should change in my script?" },
] as const;
export type QuestionId = (typeof QUESTIONS)[number]["id"];

export interface Kinds { identity: Identity; script: Script; version: Version; take: Take; session: Session; playlist: Playlist; play: Play; routine: Routine; reflection: Reflection; practice: Practice; voice: Voice }
export type Kind = keyof Kinds;
export const KINDS: Kind[] = ["identity", "script", "version", "take", "session", "playlist", "play", "routine", "reflection", "practice", "voice"];
/** What a backup carries: words, never anything about audio. */
export const TEXT_KINDS: Kind[] = ["identity", "script", "version", "reflection"];

export const lines = (text: string) => text.split("\n").map((l) => l.replace(/^[\s\-•*]+/, "").trim()).filter(Boolean);
export const paragraphs = (body: string) => body.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);

export function clock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
export function about(seconds: number) {
  if (seconds < 45) return "under a minute";
  const m = Math.max(1, Math.round(seconds / 60));
  return `about ${m} minute${m === 1 ? "" : "s"}`;
}
