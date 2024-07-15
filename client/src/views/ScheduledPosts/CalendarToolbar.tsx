import { Button, Heading, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import { useMonthlyCalendar } from "@zach.codes/react-calendar";
import { getMonthFormat } from "../../utilities/date";
import { DateTime } from "luxon";
import { useDatePreferences } from "../../context/ApplicationStateContext";

export function CalendarToolbar() {
  const { locale, currentMonth, onCurrentMonthChange } = useMonthlyCalendar();
  const { timezone } = useDatePreferences();
  if (!currentMonth) {
    return null;
  }
  return (
    <HStack justify="space-between" mb={2}>
      <Heading size="xs">
        {getMonthFormat(DateTime.fromJSDate(currentMonth))}
      </Heading>
      <HStack>
        <Button
          onClick={() =>
            onCurrentMonthChange(
              DateTime.local()
                .setZone(timezone)
                .setZone("local", { keepLocalTime: true })
                .toJSDate(),
            )
          }
          variant="ghost"
        >
          Today
        </Button>
        <IconButton
          aria-label="Previous month"
          icon={<FiArrowLeft />}
          onClick={() =>
            onCurrentMonthChange(offsetDateByMonths(currentMonth, -1))
          }
          variant="ghost"
        />
        <IconButton
          aria-label="Next month"
          icon={<FiArrowRight />}
          onClick={() =>
            onCurrentMonthChange(offsetDateByMonths(currentMonth, 1))
          }
          variant="ghost"
        />
      </HStack>
    </HStack>
  );
}

export function offsetDateByMonths(date: Date, offsetInMonths: number) {
  return DateTime.fromJSDate(date).plus({ month: offsetInMonths }).toJSDate();
}
