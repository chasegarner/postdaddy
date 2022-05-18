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
  return _offsetDateByDays(date, offsetInDays).toJSDate();
}

function _offsetDateByDays(date: Date, offsetInDays: number) {
  return DateTime.fromJSDate(date).plus({ day: offsetInDays });
}

export function offsetDateByMonths(date: Date, offsetInMonths: number) {
  return _offsetDateByMonths(date, offsetInMonths).toJSDate();
}

function _offsetDateByMonths(date: Date, offsetInMonths: number) {
  return DateTime.fromJSDate(date).plus({ month: offsetInMonths });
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
  return getDateRange(DateTime.now(), "day");
}

// TODO: Support Sunday as first day of week as a setting.
export function getWeekDateRange(): DateRange {
  return getDateRange(DateTime.now(), "week");
}

export function getMonthDateRange(date?: Date, timezone?: string): DateRange {
  return getDateRange(
    date
      ? DateTime.fromJSDate(date).setZone(timezone)
      : DateTime.now().setZone(timezone),
    "month"
  );
}

function getDateRange(date: DateTime, unit: DateTimeUnit) {
  const start = date.startOf(unit).toISO();
  const end = date.endOf(unit).toISO();
  return {
    start,
    end,
  };
}

export function getWithinOffsetDateRange(
  date: Date,
  offsetInDays: number
): DateRange {
  if (offsetInDays > 0) {
    return {
      start: date.toISOString(),
      end: _offsetDateByDays(date, offsetInDays).toISO(),
    };
  } else {
    return {
      end: date.toISOString(),
      start: _offsetDateByDays(date, offsetInDays).toISO(),
    };
  }
}

export function isInDailyPast(date: Date) {
  const otherDate = DateTime.fromJSDate(date);
  const today = _getToday();
  return today > otherDate.startOf("day");
}

export function getMonthFormat(date: Date) {
  const dt = DateTime.fromJSDate(date);
  return dt.toFormat("LLLL yyyy");
}

export function fromMonthDay(monthDay: string) {
  const date = DateTime.fromFormat(monthDay, "L-d").toJSDate();
  if (isNaN(date.getTime())) {
    return undefined;
  }
  return date;
}
