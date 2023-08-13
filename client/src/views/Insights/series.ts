import { DateTime } from "luxon";
import { BestTimeSlot } from "../../api/subreddits";

const offset = (arr: any[], offset: number) => [
  ...arr.slice(offset),
  ...arr.slice(0, offset),
];

export function generateSeries(
  utcHeatmapData: number[],
  bestTimeSlots: BestTimeSlot[] | undefined,
  userTimezone: string | undefined,
  use24HourTime: boolean,
  firstDay: "sunday" | "monday",
) {
  const now = DateTime.now();
  const offsetNow = now.setZone(userTimezone);

  const utcOffset = offsetNow.offset / 60;

  const localHeatmapData = offset(utcHeatmapData, -utcOffset);
  const days = [
    "Saturday",
    "Friday",
    "Thursday",
    "Wednesday",
    "Tuesday",
    "Monday",
    "Sunday",
  ];

  const mondayData = localHeatmapData.slice(24 * 0, 24 * 1);
  const tuesdayData = localHeatmapData.slice(24 * 1, 24 * 2);
  const wednesdayData = localHeatmapData.slice(24 * 2, 24 * 3);
  const thursdayData = localHeatmapData.slice(24 * 3, 24 * 4);
  const fridayData = localHeatmapData.slice(24 * 4, 24 * 5);
  const saturdayData = localHeatmapData.slice(24 * 5, 24 * 6);
  const sundayData = localHeatmapData.slice(24 * 6, 24 * 7);

  const dataDays = [
    saturdayData,
    fridayData,
    thursdayData,
    wednesdayData,
    tuesdayData,
    mondayData,
    sundayData,
  ];

  const heatmapSeries = dataDays.map((_data, index) => {
    const adjustedIndex = firstDay === "monday" ? (index + 6) % 7 : index;

    return {
      name: days[adjustedIndex],
      data: tagData(dataDays[adjustedIndex]!, use24HourTime),
    };
  });

  const dailyPieSeries = {
    Monday: sum(mondayData),
    Tuesday: sum(tuesdayData),
    Wednesday: sum(wednesdayData),
    Thursday: sum(thursdayData),
    Friday: sum(fridayData),
    Saturday: sum(saturdayData),
    Sunday: sum(sundayData),
  };

  const hourlyColumnSeries = computeHourlySeries(localHeatmapData);

  const bestTimesSeries = bestTimeSlots
    ? computeBestTimes(localHeatmapData, bestTimeSlots, utcOffset)
    : undefined;

  return {
    heatmapSeries,
    dailyPieSeries,
    hourlyColumnSeries,
    bestTimesSeries,
  };
}

function computeHourlySeries(localHeatmapData: number[]) {
  const data = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ];

  for (const [i, localHeatmapDatum] of localHeatmapData.entries()) {
    (data[i % data.length] as any) += localHeatmapDatum;
  }

  return data;
}

function computeBestTimes(
  localHeatmapData: number[],
  bestTimeSlots: BestTimeSlot[],
  utcOffset: number,
) {
  return bestTimeSlots.map((slot) => {
    const localSlot = (slot.slot + utcOffset) % localHeatmapData.length;
    return {
      day: Math.floor(localSlot / 24),
      minute: slot.minute,
      hour: localSlot % 24,
    };
  });
}

function sum(values: number[]) {
  return values.reduce(
    (runningTotal, currentNumber) => runningTotal + currentNumber,
    0,
  );
}

const hour12Labels = [
  "12am",
  "1am",
  "2am",
  "3am",
  "4am",
  "5am",
  "6am",
  "7am",
  "8am",
  "9am",
  "10am",
  "11am",
  "12pm",
  "1pm",
  "2pm",
  "3pm",
  "4pm",
  "5pm",
  "6pm",
  "7pm",
  "8pm",
  "9pm",
  "10pm",
  "11pm",
];

const hour24Labels = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
  "16",
  "17",
  "18",
  "19",
  "20",
  "21",
  "22",
  "23",
];

export function getHourLabels(use24HourTime: boolean) {
  return use24HourTime ? hour24Labels : hour12Labels;
}

function tagData(data: number[], use24HourTime: boolean) {
  const hourLabels = getHourLabels(use24HourTime);
  const seriesData = [];
  for (const [i, hourLabel] of hourLabels.entries()) {
    seriesData.push({
      x: hourLabel ?? "",
      y: data[i] ?? 0,
    });
  }
  return seriesData;
}
