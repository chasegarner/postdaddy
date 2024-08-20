import { DateTime } from "luxon";

import {
  createRelativeDateLabel,
  fromMonthDay,
} from "../../src/utilities/date";

test("interprets fromMonthDay correctly", () => {
  const date = fromMonthDay("01-02");
  const year = new Date().getFullYear();
  expect(date).toEqual(
    DateTime.fromISO(`${year}-01-02T00:00:00.000`).toJSDate(),
  );
});

test("fails on a bad date", () => {
  const date = fromMonthDay("02-31");
  expect(date).toEqual(undefined);
});

test("today label", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-08-20T12:00:00Z",
    locale: "en-US",
    timezone: "UTC",
    now: DateTime.fromISO("2024-08-20T00:00:00Z"),
  });
  expect(dateLabel).toEqual("Today (Tuesday, August 20)");
});

test("today label in ES locale", () => {
  const dateLabelEs = createRelativeDateLabel({
    isoDateString: "2024-08-20T12:00:00Z",
    locale: "es-MX",
    timezone: "UTC",
    now: DateTime.fromISO("2024-08-20T00:00:00Z"),
  });
  expect(dateLabelEs).toEqual("hoy (martes, 20 de agosto)");
});

test("tomorrow label, end of month", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-09-01T00:00:00Z",
    locale: "en-US",
    timezone: "UTC",
    now: DateTime.fromISO("2024-08-31T00:00:00Z"),
  });
  expect(dateLabel).toEqual("Tomorrow (Sunday, September 1)");
});

test("tomorrow label, end of year", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2025-01-01T00:00:00Z",
    locale: "en-US",
    timezone: "UTC",
    now: DateTime.fromISO("2024-12-31T00:00:00Z"),
  });
  expect(dateLabel).toEqual("Tomorrow (Wednesday, January 1, 2025)");
});

test("same year, not today or tomorrow", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-10-15T12:00:00Z",
    locale: "en-US",
    timezone: "UTC",
    now: DateTime.fromISO("2024-08-20T00:00:00Z"),
  });
  expect(dateLabel).toEqual("Tuesday, October 15");
});

test("different year", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2025-03-10T12:00:00Z",
    locale: "en-US",
    timezone: "UTC",
    now: DateTime.fromISO("2024-08-20T00:00:00Z"),
  });
  expect(dateLabel).toEqual("Monday, March 10, 2025");
});

test("today label with different timezone", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-08-20T12:00:00Z",
    locale: "en-US",
    timezone: "America/New_York",
    now: DateTime.fromISO("2024-08-20T04:00:00Z"),
  });
  expect(dateLabel).toEqual("Today (Tuesday, August 20)");
});

test("capitalization in FR locale", () => {
  const dateLabelFr = createRelativeDateLabel({
    isoDateString: "2024-08-20T12:00:00Z",
    locale: "fr-FR",
    timezone: "UTC",
    now: DateTime.fromISO("2024-08-20T00:00:00Z"),
  });
  expect(dateLabelFr).toEqual("aujourd’hui (mardi 20 août)");
});

test("past date label", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-07-15T12:00:00Z",
    locale: "en-US",
    timezone: "UTC",
    now: DateTime.fromISO("2024-08-20T00:00:00Z"),
  });
  expect(dateLabel).toEqual("Monday, July 15");
});

test("tomorrow label crossing midnight in different timezone", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-08-21T07:00:00Z", // 12:00 AM in LA
    locale: "en-US",
    timezone: "America/Los_Angeles",
    now: DateTime.fromISO("2024-08-20T23:00:00"),
  });
  expect(dateLabel).toEqual("Tomorrow (Wednesday, August 21)");
});

test("today label in America/Los_Angeles timezone", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-08-20T19:00:00Z", // 12:00 PM in LA
    locale: "en-US",
    timezone: "America/Los_Angeles",
    now: DateTime.fromISO("2024-08-20T12:00:00"),
  });
  expect(dateLabel).toEqual("Today (Tuesday, August 20)");
});

test("label just before midnight in America/Los_Angeles timezone", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-08-21T06:59:59Z", // 11:59:59 PM on August 20th in LA
    locale: "en-US",
    timezone: "America/Los_Angeles",
    now: DateTime.fromISO("2024-08-21T06:59:59Z"),
  });
  expect(dateLabel).toEqual("Today (Tuesday, August 20)");
});

test("label at midnight in America/Los_Angeles timezone", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-08-21T07:00:00Z", // 12:00 AM on August 21st in LA
    locale: "en-US",
    timezone: "America/Los_Angeles",
    now: DateTime.fromISO("2024-08-21T07:00:00Z"),
  });
  expect(dateLabel).toEqual("Today (Wednesday, August 21)");
});

test("label just after midnight in America/Los_Angeles timezone", () => {
  const dateLabel = createRelativeDateLabel({
    isoDateString: "2024-08-21T07:00:01Z", // 12:00:01 AM on August 21st in LA
    locale: "en-US",
    timezone: "America/Los_Angeles",
    now: DateTime.fromISO("2024-08-21T07:00:01Z"),
  });
  expect(dateLabel).toEqual("Today (Wednesday, August 21)");
});
