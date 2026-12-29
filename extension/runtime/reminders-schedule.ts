/** When a weekly reminder comes round next, in local time. Shared by the page (notifications.ts) and the service worker. */
export interface Reminder { routineId: string; title: string; body: string; weekday: number; hour: number; minute: number }
export const ALARM_PREFIX = "become-reminder:";
export const reminderKey = (alarm: string) => `reminder:${alarm}`;
export const LAST_RESPONSE = "reminder:last-response";

/** Expo's weekday: 1 is Sunday, 7 is Saturday. */
export function nextAt(r: Pick<Reminder, "weekday" | "hour" | "minute">, now = new Date()) {
  const at = new Date(now);
  at.setHours(r.hour, r.minute, 0, 0);
  const days = (r.weekday - 1 - now.getDay() + 7) % 7;
  at.setDate(at.getDate() + days);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 7);
  return at.getTime();
}
