/** Local notifications for routines. Nothing is sent to anyone: iOS keeps the schedule. */
import * as Notifications from "expo-notifications";
import type { Routine } from "../../shared/model";
import { db } from "./db";

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });

/** Asked only when someone turns a routine on. */
export async function mayRemind() {
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  return now.canAskAgain ? (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })).granted : false;
}
export async function clearReminders(routine: Pick<Routine, "notificationIds">) { await Promise.all(routine.notificationIds.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined))); }
/** Make iOS's schedule match the routine. Returns false when notifications are not allowed. */
export async function schedule(id: string) {
  const routine = db().get("routine", id);
  if (!routine) return true;
  await clearReminders(routine);
  const allowed = !routine.enabled || (await mayRemind()), ids: string[] = [];
  if (routine.enabled && allowed) for (const weekday of routine.days) ids.push(await Notifications.scheduleNotificationAsync({
    content: { title: routine.name, body: "Your recording is ready when you are.", sound: true, data: { routineId: id } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour: routine.hour, minute: routine.minute },
  }));
  await db().patch("routine", id, { notificationIds: ids });
  return allowed;
}
export const clearAllReminders = () => Notifications.cancelAllScheduledNotificationsAsync();
/** The routine a tapped notification belongs to. */
export function onReminderTapped(open: (routineId: string) => void) {
  const read = (r: Notifications.NotificationResponse | null) => { const id = r?.notification.request.content.data?.routineId; if (typeof id === "string") { Notifications.clearLastNotificationResponse(); open(id); } };
  read(Notifications.getLastNotificationResponse());
  const listening = Notifications.addNotificationResponseReceivedListener(read);
  return () => listening.remove();
}
