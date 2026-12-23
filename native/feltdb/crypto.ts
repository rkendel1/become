import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
export function createHash(algorithm: string) {
  if (algorithm !== "sha256") throw new Error(`${algorithm} is not available here.`);
  const hash = sha256.create();
  const it = {
    update(data: string | Uint8Array) { hash.update(typeof data === "string" ? utf8ToBytes(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); return it; },
    digest(encoding?: string) { const bytes = hash.digest(); return encoding === "hex" ? bytesToHex(bytes) : bytes; },
  };
  return it;
}
