import type { Play } from "./model.js";
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function daysLabel(days: number[]) {
  const key = [...days].sort((a, b) => a - b).join("");
  if (key === "1234567") return "Every day";
  if (key === "23456") return "Weekdays";
  if (key === "17") return "Weekends";
  return days.length ? [...days].sort((a, b) => a - b).map((d) => DAY_NAMES[d - 1]).join(", ") : "No days chosen";
}
/** The next time a routine comes round, or null when it is off. */
export function nextTime(r: { days: number[]; hour: number; minute: number; enabled: boolean }, now = new Date()): Date | null {
  if (!r.enabled || !r.days.length) return null;
  for (let ahead = 0; ahead <= 7; ahead++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead, r.hour, r.minute);
    if (at > now && r.days.includes(at.getDay() + 1)) return at;
  }
  return null;
}
/** Days in the last seven, today included, on which something was listened to. A plain count: nothing to break. */
export function daysListened(plays: Play[], now = new Date()) {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
  return new Set(plays.filter((p) => p.created >= from && p.seconds >= 30).map((p) => new Date(p.created).toDateString())).size;
}
