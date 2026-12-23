/**
 * The recovery code and what it protects. The code is 160 random bits. HKDF turns it into two unrelated keys: the
 * account key, which the server sees, and the backup key, which it never does.
 */
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToUtf8 } from "@noble/ciphers/utils.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: no I, L, O or U
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export type Random = (length: number) => Uint8Array;

export function newCode(random: Random) {
  let bits = 0, held = 0, out = "";
  for (const byte of random(20)) {
    held = (held << 8) | byte; bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(held >> bits) & 31]; held &= (1 << bits) - 1; }
  }
  return out.match(/.{4}/g)!.join("-");
}
/** What someone typed, as a code; null when it cannot be one. */
export function readCode(text: string) {
  const clean = text.toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
  return clean.length === 32 && [...clean].every((c) => ALPHABET.includes(c)) ? clean.match(/.{4}/g)!.join("-") : null;
}
const derive = (code: string, purpose: string) => hkdf(sha256, utf8ToBytes(code.replace(/-/g, "")), undefined, utf8ToBytes(purpose), 32);
export const accountKey = (code: string) => toBase64(derive(code, "become/account/v1"));

export function seal(code: string, text: string, random: Random) {
  const nonce = random(24);
  const sealed = xchacha20poly1305(derive(code, "become/backup/v1"), nonce).encrypt(utf8ToBytes(text));
  const all = new Uint8Array(24 + sealed.length);
  all.set(nonce); all.set(sealed, 24);
  return `b1.${toBase64(all)}`;
}
export function open(code: string, sealed: string) {
  if (!sealed.startsWith("b1.")) throw new Error("This backup was made by a newer version of BECOME.");
  const all = fromBase64(sealed.slice(3));
  try { return bytesToUtf8(xchacha20poly1305(derive(code, "become/backup/v1"), all.subarray(0, 24)).decrypt(all.subarray(24))); }
  catch { throw new Error("This backup could not be opened with that recovery code."); }
}

export function toBase64(bytes: Uint8Array) {
  const out: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0), left = bytes.length - i;
    out.push(B64[n >> 18]! + B64[(n >> 12) & 63]! + (left > 1 ? B64[(n >> 6) & 63]! : "") + (left > 2 ? B64[n & 63]! : ""));
  }
  return out.join("");
}
export function fromBase64(text: string) {
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let held = 0, bits = 0, at = 0;
  for (const c of text) {
    const v = B64.indexOf(c);
    if (v < 0) throw new Error("This backup is damaged.");
    held = ((held << 6) | v) & 0xffffff; bits += 6;
    if (bits >= 8) { bits -= 8; out[at++] = (held >> bits) & 255; }
  }
  return out;
}
