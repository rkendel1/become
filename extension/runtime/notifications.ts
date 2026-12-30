/**
 * expo-notifications for the extension: BECOME's routine reminders. On the phone iOS keeps a weekly schedule of local
 * notifications. Here chrome.alarms keeps it (alarms outlive the page, the service worker and a browser restart), and
 * the service worker (extension/background.ts) shows the notification and reschedules the next week. Nothing is sent to
 * anyone, as on the phone.
 *
 * Only the calls BECOME makes are here (native/lib/reminders.ts).
 */
import { ALARM_PREFIX, LAST_RESPONSE, nextAt, reminderKey, type Reminder } from "./reminders-schedule";

export const SchedulableTriggerInputTypes = { WEEKLY: "weekly" } as const;
type Response = { notification: { request: { content: { data: { routineId: string } } } } };
let last: Response | null = null;
const listeners = new Set<(r: Response) => void>();
const asResponse = (routineId: string): Response => ({ notification: { request: { content: { data: { routineId } } } } });

/** Before the app starts: a reminder that was tapped while the app was closed. */
export async function loadLastResponse() {
  const found = (await chrome.storage.session.get(LAST_RESPONSE))[LAST_RESPONSE] as { routineId?: string } | undefined;
  if (found?.routineId) last = asResponse(found.routineId);
  chrome.storage.session.onChanged.addListener((changes) => {
    const id = (changes[LAST_RESPONSE]?.newValue as { routineId?: string } | undefined)?.routineId;
    if (id) { last = asResponse(id); for (const l of listeners) l(last); }
  });
}

export function setNotificationHandler() { /* the service worker shows them */ }
async function level() { return new Promise<string>((resolve) => chrome.notifications.getPermissionLevel(resolve)); }
export async function getPermissionsAsync() { const granted = (await level()) === "granted"; return { granted, canAskAgain: false, status: granted ? "granted" : "denied" }; }
export const requestPermissionsAsync = getPermissionsAsync;

export async function scheduleNotificationAsync({ content, trigger }: { content: { title: string; body: string; data: { routineId: string } }; trigger: { weekday: number; hour: number; minute: number } }) {
  const name = `${ALARM_PREFIX}${crypto.randomUUID()}`;
  const reminder: Reminder = { routineId: content.data.routineId, title: content.title, body: content.body, weekday: trigger.weekday, hour: trigger.hour, minute: trigger.minute };
  await chrome.storage.local.set({ [reminderKey(name)]: reminder });
  await chrome.alarms.create(name, { when: nextAt(reminder) });
  return name;
}
export async function cancelScheduledNotificationAsync(name: string) { await chrome.alarms.clear(name); await chrome.storage.local.remove(reminderKey(name)); }
export async function cancelAllScheduledNotificationsAsync() {
  for (const a of await chrome.alarms.getAll()) if (a.name.startsWith(ALARM_PREFIX)) await cancelScheduledNotificationAsync(a.name);
}
export function getLastNotificationResponse() { return last; }
export function clearLastNotificationResponse() { last = null; void chrome.storage.session.remove(LAST_RESPONSE); }
export function addNotificationResponseReceivedListener(listener: (r: Response) => void) { listeners.add(listener); return { remove: () => void listeners.delete(listener) }; }
