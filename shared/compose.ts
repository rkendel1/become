/**
 * Turns an identity into a first draft to read aloud. No model and no network: the person's own words carry the
 * script, and this supplies order, concrete behaviour for the qualities they chose, and room to breathe.
 */
import { lines, paragraphs, type Identity, type Mode } from "./model.js";

/** Reading aloud, unhurried. */
export const WORDS_PER_MINUTE = 110;
const PAUSE = 3;
export const words = (text: string) => (text.match(/[\p{L}\p{N}’'-]+/gu) ?? []).length;
export function readingSeconds(body: string, pause = PAUSE) {
  const parts = paragraphs(body);
  return parts.length ? (words(body) / WORDS_PER_MINUTE) * 60 + (parts.length - 1) * pause : 0;
}

interface Quality { does: string[]; tested: string[] }
export const QUALITIES: Record<string, Quality> = {
  Confidence: {
    does: ["I say what I think in plain words, and then I stop talking.", "I walk in ready to contribute. I do not wait to be invited.", "I ask for what I need without apologizing for asking.", "I let my preparation speak, and I trust it to hold."],
    tested: ["When I feel doubt, I notice it and take the next step anyway.", "When someone disagrees with me, I stay curious. My worth is not on the table.", "When I do not know, I say so easily, and I say what I will do to find out."],
  },
  Patience: {
    does: ["I give things the time they take.", "I let people finish. The silence after they speak is not mine to fill.", "I would rather do one thing properly than three things quickly."],
    tested: ["When progress is slow, I look at how far I have come and keep going.", "When I feel the urge to rush, I drop my shoulders and slow my next sentence.", "When someone needs longer than I do, I make room for that."],
  },
  Discipline: {
    does: ["I start before I feel ready. Starting is the part that counts.", "I decide the night before what matters, and in the morning I do it first.", "I keep the small promises I make to myself.", "I finish what I said I would finish, or I say clearly that I am changing the plan."],
    tested: ["When I do not feel like it, I do the smallest honest version.", "When I miss a day, I return the next one. No drama.", "When something easier calls to me, I notice, and I come back to what I chose."],
  },
  Leadership: {
    does: ["I make the direction clear, and I say why it matters.", "I ask the quieter people what they see.", "I give credit out loud and give feedback in private.", "I make the decision that is mine to make, and I own how it turns out."],
    tested: ["When things go wrong, I ask what happened before I ask who.", "When the room is anxious, I lower my voice and name the next step.", "When I am wrong, I say it first."],
  },
  Creativity: {
    does: ["I make the rough version, because the rough version can be improved.", "I follow the idea that interests me a little further than is comfortable.", "I collect things I love and let them argue with each other.", "I protect an hour with nothing in it, and I see what turns up."],
    tested: ["When the page is empty, I make one bad mark and work from there.", "When an idea fails, I keep the part that was alive.", "When I start comparing, I go back to making."],
  },
  Courage: {
    does: ["I have the conversation I have been putting off.", "I say the true thing kindly, and I say it soon.", "I take the step that is a little larger than my comfort."],
    tested: ["When I am afraid, I ask what I would do next if I were not, and I do a small part of it.", "When it would be easier to stay quiet, I choose one sentence and say it.", "When it does not work, I am still someone who tried, and I know more than I did."],
  },
  Composure: {
    does: ["I take one breath before I answer.", "I speak a little slower than the moment is asking me to.", "I feel my feet on the floor and my hands at rest.", "I listen to the whole sentence before I decide what it means."],
    tested: ["When the conversation becomes uncomfortable, I stay in it. I can think clearly here.", "When someone raises their voice, I keep mine.", "When I feel heat rise in me, I let it pass through before I choose my words."],
  },
  Resilience: {
    does: ["I rest before I am empty.", "I ask for help while it is still a small thing to ask.", "I take what a hard day taught me and leave the rest of it behind."],
    tested: ["When something knocks me back, I let it be disappointing, and then I look for the next useful step.", "When I am tired, I treat myself the way I would treat someone I love.", "When the plan falls apart, I begin again with what is in front of me."],
  },
  Focus: {
    does: ["I choose one thing and put the others where I cannot see them.", "I give the person in front of me my whole attention.", "I know what today is for, and I can say it in one sentence."],
    tested: ["When my mind wanders, I bring it back without scolding it.", "When everything seems urgent, I ask what will still matter next week.", "When I am interrupted, I write down where I was, so I can return."],
  },
  Warmth: {
    does: ["I greet people as though I am glad to see them, because I look for the reason to be.", "I remember the small things people tell me, and I ask about them later.", "I say the kind thought out loud while it is still true."],
    tested: ["When someone is short with me, I leave room for a day I know nothing about.", "When I need to say no, I say it clearly and without coldness.", "When I am hurt, I say so before it hardens."],
  },
  Honesty: {
    does: ["I say what is true, at a time it can be heard.", "I promise less and do all of it.", "I let people see where I am still learning."],
    tested: ["When the truth is awkward, I say it early and simply.", "When I have made a mistake, I name it without a speech.", "When I am tempted to exaggerate, I trust the plain version."],
  },
  Curiosity: {
    does: ["I ask one more question than I need to.", "I look for the person who sees it differently, and I listen to them properly.", "I let myself be a beginner."],
    tested: ["When I feel certain, I check what I might be missing.", "When someone surprises me, I ask how they came to that.", "When I am bored, I look closer."],
  },
};
export const QUALITY_NAMES = Object.keys(QUALITIES);
function quality(name: string): Quality {
  const known = Object.keys(QUALITIES).find((k) => k.toLowerCase() === name.trim().toLowerCase());
  if (known) return QUALITIES[known]!;
  const word = name.trim().toLowerCase(), adjective = describes(word), it = adjective ? `being ${word}` : word;
  return { does: [`I practice ${it} in small, ordinary choices, where nobody is keeping score.`, `I know what ${it} looks like in me, and today I give it one clear moment.`], tested: [adjective ? `When it is hard to be ${word}, I do one small thing that a ${word} person would do.`.replace(/\ba ([aeiou])/, "an $1") : `When ${it} is hard to find, I do the next small thing it would do.`] };
}
/** People write "Playful" as readily as "Playfulness". */
const describes = (word: string) => /(ful|ous|ive|ed|ent|ant|able|ible|ic|ing|ish|less)$/.test(word) && !/(ment|commitment|music|logic|listening|parenting|talent)$/.test(word) || /^(calm|kind|brave|bold|honest|loyal|fair|humble|warm|open|direct|steady|strong|wise|gentle|free|happy|healthy|funny|loving|clear|quiet)$/.test(word);

const VERBS = new Set(("accept act adapt admit aim allow answer apologize appreciate approach arrive ask avoid balance be become begin believe breathe bring build call care carry celebrate challenge change check choose clean close come commit communicate complete consider continue cook create decide deliver do draw drink drive earn eat embrace encourage end enjoy enter exercise expect explain express face feel fight find finish focus follow forgive get give go greet grow guide handle have hear help hold honor hope inspire invest invite join keep know laugh lead learn leave let lift listen live look love make manage mean meet move need notice offer open own pause pay plan play practice pray prepare present protect push put raise reach read recover reflect relax remember reply respect respond rest return run save say see seek serve set share show sit sleep slow smile solve speak spend stand start stay step stick stop stretch study support take talk teach tell thank think train travel treat trust try turn understand use value wait wake walk want watch welcome work write am can will never always").split(" "));
/** The verb a word is, as "I" would say it ("asks" → "ask"), or null when it is not a verb we are sure of. */
function verb(word: string) {
  const w = word.toLowerCase();
  if (w === "be" || w === "is" || w === "are") return "am";
  if (w === "has") return "have";
  if (/^(don|won|can)['’]t$/.test(w) || VERBS.has(w)) return w;
  return [w.replace(/ies$/, "y"), w.replace(/es$/, ""), w.replace(/s$/, "")].find((form) => form !== w && VERBS.has(form)) ?? null;
}
/**
 * A line someone wrote, as a sentence they can say: "listen before speaking" → "I listen before speaking."
 * Only a line that plainly starts with a verb is given an "I"; anything else is left as they wrote it.
 */
export function firstPerson(line: string) {
  let t = line.trim().replace(/^[-•*]\s*/, "").replace(/\s+/g, " ").replace(/^(to|they|he|she)\s+(?=\p{L})/iu, "").replace(/^doesn['’]t\b/i, "don’t");
  if (!t) return "";
  const [first = "", second = ""] = t.split(" "), found = verb(first);
  if (found) t = `I ${found}${t.slice(first.length)}`;
  else if (/ly$/i.test(first) && verb(second)) t = `I ${first.toLowerCase()} ${verb(second)}${t.slice(first.length + 1 + second.length)}`;
  t = t.replace(/\bi\b/g, "I");
  t = t[0]!.toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}
/** A situation as something to step into: "difficult conversations" → "difficult conversations". */
const fragment = (line: string) => { const t = line.trim().replace(/[.!?]+$/, ""); return /^(I\b|I['’]|\p{Lu}{2})/u.test(t) ? t : t[0]!.toLowerCase() + t.slice(1); };

const OPENINGS = [
  "I take a slow breath in. I let it go. There is nowhere else I need to be.",
  "I let my shoulders drop. I breathe in, and out, at my own pace. This time is mine.",
  "I settle. I feel the weight of my body and the ground underneath it. I breathe, and I begin.",
];
const CLOSINGS = [
  ["I do not have to do this perfectly. I only have to do it next.", "I take one more breath, and I carry this with me."],
  ["None of this needs an audience. It is built in ordinary moments, and the next one is already on its way.", "I breathe in. I breathe out. I am ready to begin."],
  ["I will forget this sometimes, and I will come back to it. Coming back is part of the practice.", "I open my eyes to the day in front of me, and I take the first step."],
];
const FILLER = [
  "I picture the next hour. I see where I will be, and who will be there. I choose how I want to arrive.",
  "I think of a time I already lived this way, even for a moment. I remember what I did. That was me, too.",
  "I notice what this feels like in my body. Steady. Awake. I let it be simple.",
  "I choose one place today where I will practice this. I can see it clearly. It is small enough to do.",
];

export interface Draft { title: string; body: string; seconds: number; /** Suggested times through, when the draft is shorter than the time asked for. */ rounds: number; thin: boolean }

/** `seed` turns the wheel: the same seed always gives the same draft, the next one a different draft. */
export function compose(identity: Pick<Identity, "name" | "description" | "traits" | "behaviors" | "challenges" | "beliefs" | "feelings" | "situations" | "motivations" | "language">, mode: Mode, minutes: number, context = "", seed = 0): Draft {
  const pick = <T,>(list: readonly T[], n = 0) => list[(((seed + n) % list.length) + list.length) % list.length]!;
  const say = (text: string) => lines(text).map(firstPerson).filter(Boolean);
  const pairs = (list: string[]) => list.reduce<string[]>((out, s, i) => (i % 2 ? (out[out.length - 1] += ` ${s}`) : out.push(s), out), []);
  const own = { does: say(identity.behaviors), hard: say(identity.challenges), believes: say(identity.beliefs), feels: say(identity.feelings), why: say(identity.motivations), phrases: say(identity.language) };
  const about = say(identity.description);
  const places = lines(identity.situations).map(fragment);
  const traits = identity.traits.slice(0, 6);
  const does = traits.map((t, i) => quality(t).does.map((_, j) => pick(quality(t).does, i + j)));
  const tested = traits.map((t, i) => quality(t).tested.map((_, j) => pick(quality(t).tested, i + j)));
  const across = (sets: string[][], round: number) => sets.map((s) => s[round]).filter((s): s is string => Boolean(s));
  const names = traits.map((t) => t.toLowerCase()).map((t) => (describes(t) ? `being ${t}` : t));
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  const event = context.trim().replace(/[.!?]+$/, "");

  // [importance, text]: 1 is always kept; higher numbers are added, in order, while there is time left to fill.
  const parts: Array<[number, string]> = [[1, pick(OPENINGS)]];
  const add = (importance: number, ...text: string[]) => { for (const t of text) if (t) parts.push([importance, t]); };
  const who = () => { if (about.length) add(1, ...pairs(about)); if (list) add(about.length ? 2 : 1, `I am practicing ${list}. Not as words, but as things I do.`); };

  if (mode === "identity") {
    who();
    add(1, ...pairs(own.does)); add(1, ...pairs(across(does, 0)));
    if (places.length) add(2, `I can see it in my own life. ${places.map((p) => cap(p)).join(". ")}. These are the places where I get to live this.`);
    add(1, ...pairs(own.believes)); add(2, ...pairs(across(tested, 0))); add(2, ...pairs(own.hard));
    add(3, ...pairs(across(does, 1))); add(2, ...own.feels); add(4, FILLER[1]!); add(4, ...pairs(across(tested, 1)));
    add(5, FILLER[2]!, ...pairs(across(does, 2))); add(2, ...own.why); add(5, FILLER[3]!); add(2, ...own.phrases);
  } else if (mode === "confidence") {
    add(1, places.length ? `I think of the moments that ask the most of me. ${cap(places[0]!)}. I let one come to mind, and I stay with it.` : "I think of a moment that asks a lot of me. I let it come to mind, and I stay with it.");
    add(1, ...pairs(own.hard)); add(1, ...pairs(across(tested, 0)));
    add(2, "I have handled hard things before. I did not need to be fearless. I needed to stay.");
    add(1, ...pairs(own.believes)); add(2, ...pairs(across(tested, 1))); add(2, ...pairs(own.does)); add(3, ...pairs(across(does, 0)));
    add(3, FILLER[1]!, ...own.feels); add(4, ...pairs(across(tested, 2)), FILLER[2]!); add(4, ...pairs(across(does, 1))); add(2, ...own.phrases); add(3, ...own.why);
  } else if (mode === "performance") {
    add(1, event ? `I am getting ready for ${/^(the|a|an|my|our)\b/i.test(event) || !/^\p{L}+$/u.test(event) ? fragment(event) : event}. I have done the work I could do. Now I let myself see it.` : "I am getting ready for something that matters to me. I have done the work I could do. Now I let myself see it.");
    add(1, "I arrive with time to spare. I look around the room. I notice the light, the sounds, the people. I am allowed to be here.");
    add(1, "I begin. My first words are simple, and I say them slowly.");
    add(1, ...pairs(across(does, 0))); add(1, ...pairs(own.does));
    add(2, "Something does not go to plan. I expected that. I pause, I breathe once, and I choose what comes next.");
    add(1, ...pairs(across(tested, 0))); add(2, ...pairs(own.hard)); add(2, ...pairs(own.believes)); add(3, ...pairs(across(tested, 1))); add(3, ...own.feels);
    add(2, "And then it is done. I notice what went well before I notice anything else. I thank the people who helped.");
    add(4, ...pairs(across(does, 1)), FILLER[2]!); add(3, ...own.why, ...own.phrases);
  } else {
    const happened = say(context);
    add(1, happened.length ? "I go back to something that happened. I let myself see it again, without judging it." : "I think back over the last few days. I look for one moment when I was the person I want to be.");
    add(1, ...happened);
    add(1, "I notice what I did there. It was a choice, even if it was a quick one. I can make it again.");
    if (list) add(2, `That is what ${list} ${names.length > 1 ? "look" : "looks"} like in my life. It is not an idea. It has a time and a place.`);
    add(1, ...pairs(own.believes)); add(2, ...pairs(own.does)); add(2, "If part of it was hard, I let that be true as well. I ask what I would try next time, and I picture trying it.");
    add(2, ...pairs(across(tested, 0))); add(3, ...pairs(across(does, 0))); add(3, FILLER[3]!); add(4, ...pairs(across(tested, 1))); add(3, ...own.feels, ...own.why, ...own.phrases);
  }
  const closing = pick(CLOSINGS);
  const target = minutes * 60;
  const kept = new Set(parts.filter(([n]) => n === 1));
  const body = () => dedupe([...parts.filter((p) => kept.has(p)).map(([, t]) => t), ...closing]).join("\n\n");
  for (let n = 2; n <= 5; n++) for (const part of parts) {
    if (part[0] !== n) continue;
    kept.add(part);
    if (readingSeconds(body()) > target * 1.1) kept.delete(part);
  }
  const text = body(), seconds = readingSeconds(text);
  const label = { identity: identity.name, confidence: `${identity.name}, under pressure`, performance: event ? cap(event) : `${identity.name}, getting ready`, reflection: `${identity.name}, looking back` }[mode];
  return { title: (label || "Untitled").slice(0, 60), body: text, seconds, rounds: Math.max(1, Math.min(4, Math.round(target / Math.max(seconds, 1)))), thin: seconds < target * 0.7 };
}
const cap = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);
const dedupe = (list: string[]) => list.filter((t, i) => list.indexOf(t) === i);

/** Wording worth a second look. Advice, never a block: it is their script. */
export function secondLook(body: string): string[] {
  const notes: string[] = [];
  if (/\b(subconscious(ly)?|subliminal(ly)?|hypno\w*|reprogram\w*|theta|vibration(s|al)?|manifest(ing|ation)?)\b/i.test(body)) notes.push("Some of this describes hidden effects. Describing what you do tends to be easier to believe, and to act on.");
  if (/\b(cure[sd]?|heal(s|ed)? my (depression|anxiety|trauma)|don['’]t need (my )?(medication|therapy|a therapist))\b/i.test(body)) notes.push("BECOME is not a treatment. Please keep decisions about your health with someone qualified to help.");
  if (/\bI (never|always)\b|\b(guaranteed?|nothing can stop me|perfect(ly)? every time)\b/i.test(body)) notes.push("“Always” and “never” are hard to live up to. Try what you do when it is difficult.");
  if (/\bI['’]?m? (am )?not (a |an )?(stupid|worthless|failure|loser|ugly)\b|\bI (hate|despise) myself\b/i.test(body)) notes.push("A line here is hard on you. Try saying what you want to do instead.");
  return notes;
}

/** The next draft whose words differ from the ones there now, or null when these answers have no other. */
export function redrafted(identity: Parameters<typeof compose>[0], script: { mode: Mode; minutes: number; context?: string; drafts?: number }, now: string) {
  const from = (script.drafts ?? 0) + 1;
  for (let count = from; count < from + 20; count++) {
    const { body } = compose(identity, script.mode, script.minutes, script.context ?? "", count);
    if (body !== now) return { count, body };
  }
  return { count: from, body: null };
}
