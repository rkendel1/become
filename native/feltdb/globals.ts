/** What FeltDB's file runtime expects to find around it. Imported before it. */
import { Buffer } from "buffer";
const g = globalThis as unknown as { Buffer?: unknown; process?: { pid?: number; env?: Record<string, string> } };
g.Buffer ??= Buffer;
g.process ??= {};
g.process.env ??= {};
// One app, one process. The same number every launch, so a lock left by a launch that was killed is recognized as ours.
g.process.pid ??= 1;
