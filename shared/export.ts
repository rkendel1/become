/** Everything someone has written, as text they can read anywhere. */
import { MODES, QUESTIONS, type Identity, type Reflection, type Script, type Version } from "./model.js";
import type { Archive } from "./store.js";

const ASKED: Array<[keyof Identity, string]> = [["description", "Who I am becoming"], ["traits", "Qualities"], ["behaviors", "What I do"], ["situations", "Where it matters most"], ["challenges", "When it is hard"], ["beliefs", "What I believe"], ["motivations", "Why this matters"], ["feelings", "How it feels"], ["language", "My words"]];
export function readable(archive: Archive) {
  const of = <T,>(kind: string) => archive.docs.filter((d) => d.kind === kind).map((d) => d.doc as unknown as T);
  const day = (at: number) => new Date(at).toLocaleDateString("en-US", { dateStyle: "long" });
  const identities = of<Identity>("identity"), name = (id: string | null) => identities.find((i) => i.id === id)?.name, out = [`BECOME\nMy words, ${day(archive.savedAt)}`];
  if (identities.length) out.push("IDENTITIES");
  for (const i of identities) out.push([i.name, ...ASKED.map(([k, label]) => { const v = i[k], text = Array.isArray(v) ? v.join(", ") : String(v ?? "").trim(); return text ? `${label}\n${text}` : ""; }).filter(Boolean)].join("\n\n"));
  const scripts = of<Script>("script"), versions = of<Version>("version");
  if (scripts.length) out.push("SCRIPTS");
  for (const s of scripts) { out.push([`${s.title}\n${[MODES[s.mode].name, name(s.identityId), day(s.updated)].filter(Boolean).join(" · ")}`, s.body.trim()].filter(Boolean).join("\n\n")); for (const v of versions.filter((x) => x.scriptId === s.id)) out.push(`Earlier version, ${day(v.created)}\n\n${v.body.trim()}`); }
  const reflections = of<Reflection>("reflection");
  if (reflections.length) out.push("REFLECTIONS");
  for (const r of reflections) out.push([[day(r.created), name(r.identityId)].filter(Boolean).join(" · "), ...QUESTIONS.filter((q) => r.answers[q.id]?.trim()).map((q) => `${q.text}\n${r.answers[q.id]!.trim()}`)].join("\n\n"));
  return `${out.join("\n\n\n")}\n`;
}
