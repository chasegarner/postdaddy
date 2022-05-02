import { DateTime, DateTimeUnit } from "luxon"; // TODO: Use date-fns instead

export interface DateRange {
  start: string;
  end: string;
}

export function getToday() {
  return _getToday().toJSDate();
}

function _getToday() {
  return DateTime.now().startOf("day");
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

export function getTodayDateRange(): DateRange {
  return getCurrentDateRange("day");
}

// TODO: Support Sunday as first day of week as a setting.
export function getWeekDateRange(): DateRange {
  return getCurrentDateRange("week");
}

export function getMonthDateRange(): DateRange {
  return getCurrentDateRange("month");
}

function getCurrentDateRange(unit: DateTimeUnit) {
  const now = DateTime.now();
  const start = now.startOf(unit).toISO();
  const end = now.endOf(unit).toISO();
  return {
    start,
    end,
  };
}
