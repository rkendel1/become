/**
 * expo-notifications in the frontend of a `.app`: reminders are not available there yet. The frame has no extension API
 * and no way to schedule anything (CONVERGENCE.md G3/M4: a host capability). Said, not faked: permission is "denied", so
 * BECOME saves a routine without a reminder and tells the person so (native/lib/reminders.ts, native/screens/listen.tsx).
 */
export const SchedulableTriggerInputTypes = { WEEKLY: "weekly" } as const;
const denied = { granted: false, canAskAgain: false, status: "denied" };
export function setNotificationHandler() {}
export async function getPermissionsAsync() { return denied; }
export async function requestPermissionsAsync() { return denied; }
export async function scheduleNotificationAsync(): Promise<string> { throw new Error("Reminders are not available here."); }
export async function cancelScheduledNotificationAsync() {}
export async function cancelAllScheduledNotificationsAsync() {}
export function getLastNotificationResponse() { return null; }
export function clearLastNotificationResponse() {}
export function addNotificationResponseReceivedListener() { return { remove() {} }; }
