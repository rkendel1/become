/** What FeltDB's file runtime expects to find around it. Imported before it. */
import { Buffer } from "./buffer";
const g = globalThis as unknown as { Buffer?: unknown; process?: { pid?: number; env?: Record<string, string> } };
g.Buffer ??= Buffer;
g.process ??= {};
g.process.env ??= {};
// FeltDB reads in pieces of 64 MB unless told otherwise: far more than a phone should set aside for a small journal.
g.process.env.FELTDB_FILE_IO_CHUNK_BYTES ??= String(256 * 1024);
// One app, one process. The same number every launch, so a lock left by a launch that was killed is recognized as ours.
g.process.pid ??= 1;
