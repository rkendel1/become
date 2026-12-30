/**
 * BECOME's backend. The iOS app works without it: identities, scripts and recordings live on the phone.
 *
 * It holds one optional thing, an encrypted text backup, and the account that owns it. An account has no name,
 * e-mail address or password. The phone generates a recovery code, derives two independent keys from it (HKDF), and
 * sends only the first: the account key. The second encrypts the backup on the phone and never leaves it, so this
 * server stores text it cannot read.
 *
 * Why not FeltKit's built-in accounts: in 0.6.13 an application cannot delete one (the `_feltkit_account*`
 * collections refuse application code), and an account a customer cannot delete is not acceptable here or to Apple
 * (App Review Guideline 5.1.1(v)). This account is ordinary application data, so deleting it deletes it.
 */
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { feltkit, s } from "@feltdb/feltkit";

/** Header carrying the account key: 32 random-looking bytes, base64url. */
export const ACCOUNT_KEY_HEADER = "x-become-account-key";
const ACCOUNT_KEY = /^[A-Za-z0-9_-]{43}$/;

/**
 * BECOME's Chrome extension (extension/, its ID from extension/identity.json). Its requests carry this Origin, and
 * FeltKit refuses a change from any origin but the server's own unless the app names it (auth.trustedOrigins). Naming it
 * trusts the origin, never a caller: the account key below still decides who is asking.
 */
export const EXTENSION_ORIGIN = "chrome-extension://aeehphodfokllflgciepbonnkknimkii";
/**
 * `auth.trustedOrigins` is newer than the FeltKit this project pins (0.6.13), which ignores it: until the pin moves to a
 * FeltKit that declares it, it is typed here. The extension's account then works only against that newer FeltKit.
 */
type Auth = NonNullable<Parameters<typeof feltkit>[0]["auth"]> & { trustedOrigins?: readonly string[] };
const auth: Auth = {
  // The key has 256 bits of entropy, so its digest is a safe identifier: it cannot be guessed or reversed.
  authenticate: ({ headers }) => {
    const key = headers[ACCOUNT_KEY_HEADER];
    if (!key || !ACCOUNT_KEY.test(key)) return null;
    return { id: `acct_${bytesToHex(sha256(utf8ToBytes(key)))}`, type: "user", roles: ["person"] };
  },
  trustedOrigins: [EXTENSION_ORIGIN],
};

/**
 * Whether this server also keeps the records and recordings of an AppBoundry `.app` frontend (feltkit/store.ts,
 * feltkit/audio.ts; extension/CONVERGENCE.md). Off unless the operator sets BECOME_HOSTED_APP=1, and never on a public
 * server: any key can be made by anyone, so there they would let strangers store up to 64 MB a call. Off, a key has only
 * what BECOME 1.0 offered: an account and its bounded backup. The `.app` build (extension/m0/build-app.mjs) turns it on
 * in its own copy, since AppBoundry's guest has no environment to read.
 */
export const HOSTED_APP: boolean = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.BECOME_HOSTED_APP === "1";

export const app = feltkit({
  name: "become",
  displayName: "BECOME",
  description: "Optional encrypted backup for the BECOME iOS app.",
  roles: { person: ["account.*", "backup.*", ...(HOSTED_APP ? ["store.*", "files.read", "files.write", "files.delete"] : [])] },
  auth,
  // Deleted ciphertext also leaves FeltDB's operation history once this many newer writes exist (the minimum).
  history: { retainOperations: 1000 },
  activity: { record: "errors", retain: 500 },
  // Recordings of a `.app` (feltkit/audio.ts): one file each through a file link, up to 64 MB. Only where HOSTED_APP.
  ...(HOSTED_APP ? { services: { files: { maxBytes: 64 * 1024 * 1024 } } } : {}),
  quotas: { limit: 240, windowMs: 60_000, per: "principal" },
});

/** The record that makes an account exist. Its id in `owner` is the digest of the account key. */
export const accounts = app.collection("accounts", { owner: s.string(), createdAt: s.number() }, { unique: [["owner"]] });

/** One encrypted backup per account, split so no record is large. All parts share a revision. */
export const parts = app.collection(
  "backup_parts",
  { owner: s.string(), revision: s.number(), index: s.number(), count: s.number(), savedAt: s.number(), data: s.string({ maxLength: 60_000 }) },
  { indexes: [{ fields: ["owner"] }] },
);
