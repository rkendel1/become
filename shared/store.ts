/**
 * What BECOME remembers, in FeltDB. The phone runs its own FeltDB (native/feltdb/), so everything works with no network
 * and no account. Each change is one FeltDB transaction, and screens show it only once it is committed.
 */
import { KINDS, TEXT_KINDS, type Doc, type Kind, type Kinds } from "./model.js";

export type Operation = { collection: string; id: string; value?: Record<string, unknown> };
/** An open FeltDB, as the store needs it. */
export interface State {
  all(collection: string): Promise<Array<Record<string, unknown>>>;
  commit(operations: Operation[]): Promise<void>;
  /** Rewrite the files without what was deleted. */
  compact(): Promise<void>;
  /** Close, delete every file, and open empty. */
  destroy(): Promise<void>;
}
export type New<K extends Kind> = Omit<Kinds[K], keyof Doc>;
export interface Archive { format: "become/1"; savedAt: number; docs: Array<{ kind: Kind; doc: Doc }> }
const SETTINGS = "setting";

/** The files one record owns: sound, and what a voice was learned as. */
const filesOf = (doc: { file?: string | null; model?: string }) => [doc.file, doc.model].filter((f): f is string => Boolean(f));

/** Changes gathered while deciding, committed together or not at all. */
class Batch {
  operations = new Map<string, Operation>();
  put<K extends Kind>(kind: K, doc: Kinds[K]) { this.operations.set(`${kind}/${doc.id}`, { collection: kind, id: doc.id, value: doc as unknown as Record<string, unknown> }); }
  drop(kind: Kind, id: string) { this.operations.set(`${kind}/${id}`, { collection: kind, id }); }
}

export class Store {
  #state: State;
  #docs = new Map<Kind, Map<string, Doc>>();
  #lists = new Map<Kind, Doc[]>();
  #settings = new Map<string, string>();
  #listeners = new Set<() => void>();
  #queue: Promise<unknown> = Promise.resolve();
  #id: () => string;
  #now: () => number;
  /** Rises with every change to words a backup carries. */
  textRevision = 0;

  private constructor(state: State, options: { id: () => string; now?: () => number }) {
    this.#state = state;
    this.#id = options.id;
    this.#now = options.now ?? Date.now;
  }
  static async open(state: State, options: { id: () => string; now?: () => number }) {
    const store = new Store(state, options);
    await store.#load();
    return store;
  }
  async #load() {
    for (const kind of KINDS) this.#docs.set(kind, new Map((await this.#state.all(kind)).map((d) => { const { __version, ...doc } = d; return [String(doc.id), doc as unknown as Doc]; })));
    this.#settings = new Map((await this.#state.all(SETTINGS)).map((r) => [String(r.id), String(r.value)]));
    this.#lists.clear();
  }
  subscribe = (listener: () => void) => { this.#listeners.add(listener); return () => { this.#listeners.delete(listener); }; };
  #changed(kinds: Iterable<Kind>) {
    for (const kind of kinds) { this.#lists.delete(kind); if (TEXT_KINDS.includes(kind)) this.textRevision++; }
    for (const listener of this.#listeners) listener();
  }
  /** One change at a time: decide from what is there now, commit, then show it. */
  #change<T>(decide: (batch: Batch) => T): Promise<T> {
    const run = this.#queue.then(async () => {
      const batch = new Batch(), result = decide(batch), operations = [...batch.operations.values()];
      if (operations.length) {
        await this.#state.commit(operations);
        for (const o of operations) { const kind = this.#docs.get(o.collection as Kind)!; o.value ? kind.set(o.id, o.value as unknown as Doc) : kind.delete(o.id); }
        this.#changed(new Set(operations.map((o) => o.collection as Kind)));
      }
      return result;
    });
    this.#queue = run.catch(() => undefined);
    return run;
  }

  /** Newest first. The same array until something of this kind changes, so screens can compare it. */
  list<K extends Kind>(kind: K): Array<Kinds[K]> {
    let list = this.#lists.get(kind);
    if (!list) this.#lists.set(kind, (list = [...this.#docs.get(kind)!.values()].sort((a, b) => b.created - a.created || (a.id < b.id ? 1 : -1))));
    return list as Array<Kinds[K]>;
  }
  get<K extends Kind>(kind: K, id: string | null | undefined): Kinds[K] | undefined {
    return id ? (this.#docs.get(kind)!.get(id) as Kinds[K] | undefined) : undefined;
  }
  add<K extends Kind>(kind: K, fields: New<K>): Promise<Kinds[K]> {
    return this.#change((batch) => {
      const at = this.#now(), doc = { ...fields, id: this.#id(), created: at, updated: at } as unknown as Kinds[K];
      batch.put(kind, doc);
      return doc;
    });
  }
  patch<K extends Kind>(kind: K, id: string, fields: Partial<New<K>>): Promise<Kinds[K]> {
    return this.#change((batch) => {
      const old = this.get(kind, id);
      if (!old) throw new Error("That no longer exists.");
      const doc = { ...old, ...fields, updated: this.#now() } as Kinds[K];
      batch.put(kind, doc);
      return doc;
    });
  }

  /** Replace a script's text, keeping the one it had. */
  rewrite(id: string, body: string) {
    return this.#change((batch) => {
      const script = this.get("script", id);
      if (!script) throw new Error("That script no longer exists.");
      if (script.body === body) return script;
      const at = this.#now(), next = { ...script, body, updated: at };
      if (script.body.trim()) batch.put("version", { id: this.#id(), created: script.updated, updated: script.updated, scriptId: id, body: script.body });
      batch.put("script", next);
      return next;
    });
  }

  /** Delete one thing and what only makes sense with it. Returns the audio files nothing refers to any more. */
  async remove(kind: Kind, id: string, options: { withContents?: boolean } = {}): Promise<string[]> {
    const files = await this.#change((batch) => {
      const gone = new Set<string>(), found = new Set<string>();
      const drop = (k: Kind, i: string) => {
        const doc = this.#docs.get(k)!.get(i) as (Doc & { file?: string | null; model?: string }) | undefined;
        if (!doc) return;
        for (const f of filesOf(doc)) found.add(f);
        gone.add(`${k}/${i}`);
        batch.drop(k, i);
      };
      const dropScript = (i: string) => {
        for (const s of this.list("session")) if (s.scriptId === i) drop("session", s.id);
        for (const t of this.list("take")) if (t.scriptId === i) drop("take", t.id);
        for (const v of this.list("version")) if (v.scriptId === i) drop("version", v.id);
        drop("script", i);
      };
      if (kind === "script") dropScript(id);
      else if (kind === "identity") {
        for (const s of this.list("script")) if (s.identityId === id) { if (options.withContents) dropScript(s.id); else batch.put("script", { ...s, identityId: null }); }
        for (const s of this.list("session")) if (s.identityId === id && !gone.has(`session/${s.id}`)) batch.put("session", { ...s, identityId: null });
        for (const r of this.list("reflection")) if (r.identityId === id) drop("reflection", r.id);
        if (options.withContents) for (const p of this.list("practice")) if (p.identityId === id) drop("practice", p.id);
        drop("identity", id);
      } else if (kind === "voice") {
        // The voice, and if they ask, everything it ever said.
        const made = this.list("take").filter((t) => t.madeWith === id);
        if (options.withContents) { for (const s of this.list("session")) if (s.generated && s.takeIds.some((t) => made.some((m) => m.id === t))) drop("session", s.id); for (const t of made) drop("take", t.id); }
        else for (const t of made) batch.put("take", { ...t, madeWith: null });
        drop("voice", id);
      } else drop(kind, id);
      // Whatever still points at a recording that is going stops pointing at it.
      const lost = (session: string | null) => session !== null && gone.has(`session/${session}`);
      for (const p of this.list("play")) if (lost(p.sessionId)) drop("play", p.id);
      for (const p of this.list("playlist")) if (p.sessionIds.some(lost)) batch.put("playlist", { ...p, sessionIds: p.sessionIds.filter((s) => !lost(s)) });
      for (const r of this.list("routine")) if (lost(r.sessionId)) batch.put("routine", { ...r, sessionId: null });
      const missing = (k: Kind, i: string | null | undefined) => Boolean(i) && gone.has(`${k}/${i}`);
      for (const r of this.list("reflection")) if (!gone.has(`reflection/${r.id}`) && (lost(r.sessionId) || missing("practice", r.practiceId))) batch.put("reflection", { ...r, sessionId: lost(r.sessionId) ? null : r.sessionId, ...(missing("practice", r.practiceId) ? { practiceId: null } : {}) });
      for (const p of this.list("practice")) if (!gone.has(`practice/${p.id}`) && (missing("identity", p.identityId) || missing("script", p.scriptId))) batch.put("practice", { ...p, identityId: missing("identity", p.identityId) ? null : p.identityId, scriptId: missing("script", p.scriptId) ? null : p.scriptId });
      return [...found];
    });
    // Deleted words also leave the files on disk, not only the lists on screen.
    await (this.#queue = this.#queue.then(() => this.#state.compact()));
    return files;
  }

  setting(name: string) { return this.#settings.get(name) ?? null; }
  async set(name: string, value: string | null) {
    await (this.#queue = this.#queue.then(() => this.#state.commit([{ collection: SETTINGS, id: name, ...(value === null ? {} : { value: { id: name, value } }) }])));
    if (value === null) this.#settings.delete(name); else this.#settings.set(name, value);
    this.#changed([]);
  }

  /** Every file a take, a recording or a practice refers to. */
  files() { return new Set([...this.list("take"), ...this.list("session"), ...this.list("practice"), ...this.list("voice")].flatMap(filesOf)); }

  /** Everything, gone: FeltDB's files are deleted, not emptied. */
  async erase() {
    await (this.#queue = this.#queue.then(async () => { await this.#state.destroy(); await this.#load(); }));
    this.#changed(KINDS);
  }

  archive(kinds: Kind[] = KINDS): Archive {
    return { format: "become/1", savedAt: this.#now(), docs: kinds.flatMap((kind) => this.list(kind).map((doc) => ({ kind, doc }))) };
  }
  /** Bring a backup in. The later edit of the same thing wins; nothing here is deleted. */
  merge(archive: Archive): Promise<number> {
    if (archive?.format !== "become/1" || !Array.isArray(archive.docs)) return Promise.reject(new Error("This is not a BECOME backup."));
    return this.#change((batch) => {
      for (const { kind, doc } of archive.docs) {
        if (!TEXT_KINDS.includes(kind) || typeof doc?.id !== "string") continue;
        const mine = this.#docs.get(kind)!.get(doc.id);
        if (!mine || mine.updated < doc.updated) batch.put(kind, doc as never);
      }
      return batch.operations.size;
    });
  }
}
