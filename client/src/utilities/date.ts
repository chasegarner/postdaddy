import { DateTime, DateTimeUnit } from "luxon";
import { capitalize } from "./string";

// This solution isn't good, but there should be no case where toISO returns an invalid date.
const FIRST_VALID_ISO_DATE = "1970-01-01T00:00:00Z";
const LAST_VALID_ISO_DATE = "2038-01-19T03:14:07Z";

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

export function getWeekDateRangeFromStartDate(
  timezone?: string,
  dayOffset = 0,
): DateRange {
  const startDate = DateTime.now()
    .plus({ days: dayOffset })
    .setZone(timezone)
    .startOf("day");
  const endDate = startDate.plus({ days: 6 }).endOf("day");
  return {
    start: startDate.toISO() ?? FIRST_VALID_ISO_DATE,
    end: endDate.toISO() ?? LAST_VALID_ISO_DATE,
  };
}

export function getMonthDateRangeFromStartDate(
  timezone?: string,
  dayOffset = 0,
): DateRange {
  const startDate = DateTime.now()
    .plus({ days: dayOffset })
    .setZone(timezone)
    .startOf("day");
  const endDate = startDate.plus({ days: 30 }).endOf("day");
  return {
    start: startDate.toISO() ?? FIRST_VALID_ISO_DATE,
    end: endDate.toISO() ?? LAST_VALID_ISO_DATE,
  };
}

export function getMonthDateRange(
  date?: DateTime,
  timezone?: string,
): DateRange {
  return getDateRange(
    date ? date.setZone(timezone) : DateTime.now().setZone(timezone),
    "month",
  );
}

function getDateRange(date: DateTime, unit: DateTimeUnit) {
  const start = date.startOf(unit).toISO() ?? FIRST_VALID_ISO_DATE;
  const end = date.endOf(unit).toISO() ?? LAST_VALID_ISO_DATE;
  return {
    start,
    end,
  };
}

export function getWithinOffsetDateRange(
  date: DateTime,
  offsetInDays: number,
): DateRange {
  if (offsetInDays > 0) {
    return {
      start: date.toISO() ?? FIRST_VALID_ISO_DATE,
      end: offsetDateByDays(date, offsetInDays).toISO() ?? LAST_VALID_ISO_DATE,
    };
  }
  return {
    end: date.toISO() ?? LAST_VALID_ISO_DATE,
    start: offsetDateByDays(date, offsetInDays).toISO() ?? FIRST_VALID_ISO_DATE,
  };
}

export function getOffsetDateRangeFromToday(
  offsetInDays: number,
  timezone: string | undefined,
) {
  const startDate = DateTime.now().setZone(timezone).startOf("day");
  return getWithinOffsetDateRange(startDate, offsetInDays);
}

export function isInDailyPast(
  otherDate: DateTime,
  timezone: string | undefined,
) {
  const today = getToday(timezone);
  return today > otherDate.startOf("day");
}

export function getMonthFormat(date: DateTime) {
  return date.toFormat("LLLL yyyy");
}

export function fromMonthDay(monthDay: string) {
  const date = DateTime.fromFormat(monthDay, "L-d").toJSDate();
  if (Number.isNaN(date.getTime())) {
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
  timezone: string | undefined,
): DateRange {
  const startDate = DateTime.fromJSDate(start).setZone(timezone, {
    keepLocalTime: true,
  });
  const endDate = DateTime.fromJSDate(end)
    .setZone(timezone, { keepLocalTime: true })
    .endOf("day");

  return {
    start: startDate.toISO() ?? FIRST_VALID_ISO_DATE,
    end: endDate.toISO() ?? LAST_VALID_ISO_DATE,
  };
}

export function getSimpleDateFromString(isoDate: string) {
  return DateTime.fromISO(isoDate, { setZone: true })
    .setZone("local", { keepLocalTime: true })
    .toJSDate();
}

export function getSimpleDatesInRange(
  range: DateRange,
  timezone: string | undefined,
) {
  const startDate = DateTime.fromISO(range.start);
  const endDate = DateTime.fromISO(range.end);

  if (endDate <= startDate) {
    return [];
  }

  const dates: string[] = [];
  let currentDate = startDate;

  while (currentDate <= endDate) {
    dates.push(currentDate.toFormat("yyyy-MM-dd"));
    currentDate = currentDate.plus({ days: 1 });
  }

  return dates;
}

export function formatBillingDate(
  date: string,
  timezone: string | undefined,
  use24HourTime: boolean,
) {
  return DateTime.fromISO(date)
    .setLocale(navigator.language)
    .setZone(timezone)
    .toLocaleString({
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
      timeZoneName: "shortGeneric",
    });
}

export function makeShortFormatDate(
  iso_date: string,
  timezone: string | undefined,
  use24HourTime: boolean,
) {
  const userLang = navigator.language;
  return DateTime.fromISO(iso_date)
    .setZone(timezone)
    .setLocale(userLang)
    .toLocaleString({
      year: "numeric",
      day: "numeric",
      month: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
    });
}

export function makeVeryShortFormatDate(
  iso_date: string,
  timezone: string | undefined,
  allNumeric: boolean,
) {
  const userLang = navigator.language;
  return DateTime.fromISO(iso_date)
    .setZone(timezone)
    .setLocale(userLang)
    .toLocaleString({
      year: "numeric",
      day: "numeric",
      month: allNumeric ? "numeric" : "short",
    });
}

export function createRelativeDateLabel({
  isoDateString,
  timezone,
  locale,
  now,
}: {
  isoDateString: string;
  timezone: string;
  locale: string;
  now?: DateTime;
}) {
  const date = DateTime.fromISO(isoDateString)
    .setZone(timezone)
    .setLocale(locale);

  const resolvedNow =
    now?.setZone(timezone).setLocale(locale) ??
    DateTime.now().setZone(timezone).setLocale(locale);

  const isThisYear = date.year === resolvedNow.year;
  const isToday = date.hasSame(resolvedNow, "day");
  const isTomorrow =
    date.startOf("day").diff(resolvedNow.startOf("day"), "days").days === 1;

  const shortDate = date.toLocaleString({
    weekday: "long",
    year: isThisYear ? undefined : "numeric",
    day: "numeric",
    month: "long",
  });

  const weekDayName = date.toFormat("EEEE");

  if (isToday || isTomorrow) {
    const relativeDate =
      date.toRelativeCalendar({
        base: resolvedNow,
        locale,
        unit: "days",
      }) ?? "";
    // isCapitalized is used to make sure that the relative date matches the
    // capitalization of the current locale
    return `${
      isCapitalized(weekDayName) ? capitalize(relativeDate) : relativeDate
    } (${shortDate})`;
  }

  return shortDate;
}

function isCapitalized(value: string) {
  return value.length > 0 && value.charAt(0) === value.charAt(0).toUpperCase();
}
