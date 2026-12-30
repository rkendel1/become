/**
 * expo-secure-store for the extension: the recovery code and FeltKit's session token, in chrome.storage.local, read
 * into memory before the app starts (`loadSecrets`) so `getItem` can stay synchronous as on the phone.
 *
 * Weaker than the iPhone's Keychain: chrome.storage.local is a file in the browser profile, not hardware-backed and not
 * tied to the device being unlocked. Access is limited to the extension's own pages and service worker
 * (TRUSTED_CONTEXTS), never content scripts, as FeltKit's generated extension host does for its token.
 */
const PREFIX = "secure:";
const values = new Map<string, string>();

export async function loadSecrets() {
  await chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
  const all = await chrome.storage.local.get(null);
  for (const [k, v] of Object.entries(all)) if (k.startsWith(PREFIX) && typeof v === "string") values.set(k.slice(PREFIX.length), v);
}

export const WHEN_UNLOCKED = 0, AFTER_FIRST_UNLOCK = 1, ALWAYS = 2, WHEN_PASSCODE_SET_THIS_DEVICE_ONLY = 3, WHEN_UNLOCKED_THIS_DEVICE_ONLY = 4, AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 5;
export function getItem(key: string) { return values.get(key) ?? null; }
export async function getItemAsync(key: string) { return getItem(key); }
export function setItem(key: string, value: string) { values.set(key, value); void chrome.storage.local.set({ [PREFIX + key]: value }); }
export async function setItemAsync(key: string, value: string) { values.set(key, value); await chrome.storage.local.set({ [PREFIX + key]: value }); }
export async function deleteItemAsync(key: string) { values.delete(key); await chrome.storage.local.remove(PREFIX + key); }
export async function isAvailableAsync() { return true; }
