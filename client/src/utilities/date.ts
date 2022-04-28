import { DateTime } from "luxon"; // TODO: Use date-fns instead

export function getToday() {
  return DateTime.now()
    .set({ hour: 0, minute: 0, second: 0, millisecond: 0 })
    .toJSDate();
}

export function offsetDateByDays(date: Date, offsetInDays: number) {
  return DateTime.fromJSDate(date).plus({ day: offsetInDays }).toJSDate();
}

export function getCurrentHour() {
  return DateTime.now().toJSDate().getHours();
}

export function getCurrentMinute() {
  return DateTime.now().toJSDate().getMinutes();
}

export function isToday(date: Date) {
  const today = getToday();
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  );
}
