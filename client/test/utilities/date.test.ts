import { DateTime } from "luxon"; // TODO: Use date-fns instead

import { fromMonthDay } from "../../src/utilities/date";

test("interprets fromMonthDay correctly", () => {
  const date = fromMonthDay("01-02");
  expect(date).toEqual(DateTime.fromISO("2022-01-02T00:00:00.000").toJSDate());
});

test("fails on a bad date", () => {
  const date = fromMonthDay("02-31");
  expect(date).toEqual(undefined);
});
