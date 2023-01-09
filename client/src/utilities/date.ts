import { DateTime, DateTimeUnit } from "luxon";

export interface DateRange {
  start: string;
  end: string;
}

export function getToday(timezone: string | undefined) {
  return nowWithTimezoneOffset(timezone).startOf("day");
}

export function offsetDateByDays(date: DateTime, offsetInDays: number) {
  return date.plus({ day: offsetInDays });
}

export function getCurrentHour(timezone: string | undefined) {
  return nowWithTimezoneOffset(timezone).toJSDate().getHours();
}

export function getCurrentMinute(timezone: string | undefined) {
  return nowWithTimezoneOffset(timezone).toJSDate().getMinutes();
}

export function isToday(date: Date, timezone: string | undefined) {
  const today = getToday(timezone);
  return (
    date.getFullYear() === today.year &&
    date.getMonth() + 1 === today.month &&
    date.getDate() === today.day
  );
}

export function getTodayDateRange(): DateRange {
  return getDateRange(DateTime.now(), "day");
}

// TODO: Support Sunday as first day of week as a setting.
export function getWeekDateRange(timezone?: string): DateRange {
  return getDateRange(DateTime.now().setZone(timezone), "week");
}

export function getMonthDateRange(
  date?: DateTime,
  timezone?: string
): DateRange {
  return getDateRange(
    date ? date.setZone(timezone) : DateTime.now().setZone(timezone),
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
  date: DateTime,
  offsetInDays: number
): DateRange {
  if (offsetInDays > 0) {
    return {
      start: date.toISO(),
      end: offsetDateByDays(date, offsetInDays).toISO(),
    };
  } else {
    return {
      end: date.toISO(),
      start: offsetDateByDays(date, offsetInDays).toISO(),
    };
  }
}

export function isInDailyPast(
  otherDate: DateTime,
  timezone: string | undefined
) {
  const today = getToday(timezone);
  return today > otherDate.startOf("day");
}

export function getMonthFormat(date: DateTime) {
  return date.toFormat("LLLL yyyy");
}

export function fromMonthDay(monthDay: string) {
  const date = DateTime.fromFormat(monthDay, "L-d").toJSDate();
  if (isNaN(date.getTime())) {
    return undefined;
  }
  return date;
}

export function nowWithTimezoneOffset(timezone: string | undefined) {
  return DateTime.now()
    .setZone(timezone)
    .setZone("local", { keepLocalTime: true });
}

export function makeIsoStringDateRange(
  start: Date,
  end: Date,
  timezone: string | undefined
): DateRange {
  const startDate = DateTime.fromJSDate(start).setZone(timezone, {
    keepLocalTime: true,
  });
  const endDate = DateTime.fromJSDate(end)
    .setZone(timezone, { keepLocalTime: true })
    .endOf("day");

  return {
    start: startDate.toISO(),
    end: endDate.toISO(),
  };
}

export function getSimpleDateFromString(isoDate: string) {
  return DateTime.fromISO(isoDate, { setZone: true })
    .setZone("local", { keepLocalTime: true })
    .toJSDate();
}
