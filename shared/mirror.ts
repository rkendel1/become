/**
 * Mirror Mode: what to say while looking at yourself. Assembled on the phone from the person's own words, like drafts
 * are. It measures time and, when it can, pace. It never judges a face, a voice, a mood or a personality.
 */
import { compose, firstPerson, QUALITIES, words } from "./compose.js";
import { lines, paragraphs, type ExerciseId, type Identity, type Script } from "./model.js";

/** Words to read aloud, or something to do in your own words. */
export interface Step { kind: "say" | "do"; text: string }
export const EXERCISES: Array<{ id: ExerciseId; name: string; line: string; ask?: string; hint?: string }> = [
  { id: "rehearsal", name: "Identity rehearsal", line: "Say who you are becoming, to yourself" },
  { id: "confidence", name: "Confidence", line: "Stay with yourself when it is hard" },
  { id: "introduction", name: "Introduce yourself", line: "Your name, what you do, what you care about" },
  { id: "conversation", name: "A difficult conversation", line: "Find the first sentences before you need them", ask: "What do you need to talk about?", hint: "the missed deadline" },
  { id: "leadership", name: "Speaking as a leader", line: "Decide, explain, and leave room for others" },
  { id: "commitment", name: "A personal commitment", line: "One promise, small enough to keep", ask: "What will you do?", hint: "call my brother on Sunday" },
];
const NOBODY = { name: "", description: "", traits: [], behaviors: "", challenges: "", beliefs: "", feelings: "", situations: "", motivations: "", language: "" };
const say = (text: string): Step => ({ kind: "say", text }), act = (text: string): Step => ({ kind: "do", text });
const own = (text: string, most: number) => lines(text).slice(0, most).map(firstPerson).filter(Boolean).map(say);

export function steps(exercise: ExerciseId, identity?: Omit<Identity, "id" | "created" | "updated"> | null, script?: Pick<Script, "body"> | null, about = ""): Step[] {
  const who = identity ?? NOBODY, topic = about.trim().replace(/[.!?]+$/, "");
  switch (exercise) {
    case "rehearsal": return paragraphs(script?.body.trim() ? script.body : compose(who, "identity", 3).body).map(say);
    case "confidence": return paragraphs(compose(who, "confidence", 3).body).map(say);
    case "introduction": return [
      act("Look at yourself the way you look at someone you are glad to see."),
      act("Say your name. Then stop for a moment, and let it be heard."),
      act("Say what you do, in one plain sentence."),
      ...own(who.description, 2),
      act("Say one thing you care about in it, and why."),
      act("Say it all once more, a little slower. End on a full stop, not a question."),
    ];
    case "conversation": return [
      act(topic ? `You need to talk about ${topic}. Picture where you will be, and who will be there.` : "Think of a conversation you have been putting off. Picture where you will be, and who will be there."),
      act("Say what happened, the way a camera would have seen it."),
      act("Say how it affected you. Begin with “I”."),
      act("Say what you are asking for. One thing."),
      act("Now stop, and count to three. The silence is not yours to fill."),
      say("I hear you. I would like to understand that better."),
      act("Say your request once more, as if they had disagreed."),
      ...own(who.challenges, 2),
    ];
    case "leadership": return [
      act("Put both feet on the floor. Let your shoulders drop. Begin only when you are ready."),
      act("Say what has been decided, or what you recommend. Then give the reason."),
      act("Say what you do not know yet, without apologizing for it."),
      ...QUALITIES.Leadership!.does.slice(0, 2).map(say),
      act("Thank one person by name, for something they did."),
      act("Ask a question, and wait for the answer."),
      ...own(who.behaviors, 2),
    ];
    case "commitment": return [
      topic ? say(promise(topic)) : act("Say one thing you will do. Make it small enough to finish."),
      act("Say when you will do it, and where you will be."),
      act("Say what could get in the way."),
      act("Say what you will do then."),
      ...own(who.motivations, 1),
      act("Look at yourself, and say the promise once more."),
    ];
  }
}
/** "call my brother" and "I call my brother" → "I will call my brother." Anything else is left in their words. */
export function promise(text: string) {
  const line = firstPerson(text.trim().replace(/^(I['’]ll|I will|I am going to|I['’]m going to)\s+/i, ""));
  return line.replace(/^I (?!will\b|won['’]t\b|don['’]t\b|am\b|can['’]?t?\b|have\b|never\b|always\b)/, "I will ").replace(/^I am\b/, "I will be");
}

export const SPEEDS = [{ id: 90, name: "Slow" }, { id: 120, name: "Natural" }, { id: 150, name: "Brisk" }, { id: 0, name: "I’ll turn the page" }] as const;
/** How long a step stays up when it turns by itself. An action needs time to read it and then time to do it. */
export const stepSeconds = (step: Step, wordsPerMinute: number) => (words(step.text) / wordsPerMinute) * 60 + (step.kind === "do" ? 9 : 1.5);

/**
 * Words a minute, or null whenever it would be a guess: only for a text read to its end, and only with enough speech.
 * It assumes the words were read as written, and the screen says so.
 */
export function pace(list: Step[], spoken: number | null, reachedEnd: boolean) {
  const count = list.reduce((n, s) => n + words(s.text), 0);
  if (!reachedEnd || spoken === null || spoken < 20 || count < 40 || list.some((s) => s.kind === "do")) return null;
  const rate = Math.round((count / spoken) * 60);
  return rate >= 50 && rate <= 260 ? rate : null;
}
