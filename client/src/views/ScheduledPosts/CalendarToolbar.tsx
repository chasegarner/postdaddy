import { Button, Heading, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import { useMonthlyCalendar } from "@zach.codes/react-calendar";
import { getMonthFormat, offsetDateByMonths } from "../../utilities/date";

export function CalendarToolbar() {
  let { locale, currentMonth, onCurrentMonthChange } = useMonthlyCalendar();
  if (!currentMonth) {
    return null;
  }
  return (
    <HStack mb={2} justify={"space-between"}>
      <Heading size={"xs"}>{getMonthFormat(currentMonth)}</Heading>
      <HStack>
        <Button
          variant={"ghost"}
          onClick={() => onCurrentMonthChange(new Date())}
        >
          Today
        </Button>
        <IconButton
          variant={"ghost"}
          aria-label="Previous month"
          icon={<FiArrowLeft />}
          onClick={() =>
            onCurrentMonthChange(offsetDateByMonths(currentMonth, -1))
          }
        />
        <IconButton
          variant={"ghost"}
          aria-label="Next month"
          icon={<FiArrowRight />}
          onClick={() =>
            onCurrentMonthChange(offsetDateByMonths(currentMonth, 1))
          }
        />
      </HStack>
    </HStack>
  );
}
