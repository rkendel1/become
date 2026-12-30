/**
 * The extension's service worker. It holds no state of BECOME's and never opens FeltDB: everything it needs is in
 * chrome.alarms and chrome.storage, so it can be stopped and started by Chrome at any moment. Listeners are registered at
 * the top level, so a restarted worker receives the event that woke it.
 *
 *   - The toolbar button opens BECOME in the side panel.
 *   - Storage is closed to content scripts (there are none; this is a second lock).
 *   - A routine's alarm shows its reminder and is set again for the next week, in local time.
 *   - Tapping a reminder opens BECOME, which plays that routine's recording (native/App.tsx onReminderTapped).
 */
import { ALARM_PREFIX, LAST_RESPONSE, nextAt, reminderKey, type Reminder } from "../runtime/reminders-schedule";

const lockStorage = () => chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
chrome.runtime.onInstalled.addListener(() => { void lockStorage(); void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }); });
chrome.runtime.onStartup.addListener(() => void lockStorage());

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  const reminder = (await chrome.storage.local.get(reminderKey(alarm.name)))[reminderKey(alarm.name)] as Reminder | undefined;
  if (!reminder) return; // cancelled while it was due
  await chrome.alarms.create(alarm.name, { when: nextAt(reminder) });
  chrome.notifications.create(alarm.name, { type: "basic", iconUrl: "icons/icon.png", title: reminder.title, message: reminder.body, priority: 1 });
});

chrome.notifications.onClicked.addListener(async (id) => {
  if (!id.startsWith(ALARM_PREFIX)) return;
  const reminder = (await chrome.storage.local.get(reminderKey(id)))[reminderKey(id)] as Reminder | undefined;
  chrome.notifications.clear(id);
  if (!reminder) return;
  await chrome.storage.session.set({ [LAST_RESPONSE]: { routineId: reminder.routineId, at: Date.now() } });
  const window = await chrome.windows.getLastFocused().catch(() => undefined);
  try { if (window?.id === undefined) throw new Error("no window"); await chrome.sidePanel.open({ windowId: window.id }); }
  catch { await chrome.tabs.create({ url: chrome.runtime.getURL("sidepanel.html") }); }
});

/** For tests and diagnosis: whether this worker has started, without opening anything. */
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message?.type !== "become:ping") return;
  reply({ ok: true, startedAt: STARTED });
});
const STARTED = Date.now();
