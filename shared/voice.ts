/** What someone agrees to, and what they read aloud, before BECOME learns their voice. The words they agreed to are kept with it. */
export const AGREEMENT = "This is my own voice. I agree that BECOME learns it on this iPhone, to say my scripts to me.";
export const SAMPLE = "This is my own voice, and I am reading this aloud myself. I would like BECOME to learn it, on this iPhone, so that I can hear my scripts without recording each one. I am speaking the way I speak to someone I trust. I can delete this voice whenever I want.";
export const PREVIEW = "I take a slow breath in, and I let it go. This is how I sound here.";
/** Enough clear speech to learn from, and not so noisy or faint that the voice would be too. */
export const LEAST_SPOKEN = 8;
export function sampleProblem(levels: { verdict: "good" | "quiet" | "loud" | "silent"; spoken: number }): string | null {
  if (levels.verdict === "silent") return "BECOME heard nothing. Check that nothing covers the microphone, and read it again.";
  if (levels.verdict === "loud") return "Some of it was too loud and crackles, and your voice would too. Hold the phone a little further away and read it again.";
  if (levels.verdict === "quiet") return "That was too quiet to learn from. Come a little closer to the phone and read it again.";
  if (levels.spoken < LEAST_SPOKEN) return "That was too short to learn from. Please read all of it, in your ordinary voice.";
  return null;
}
