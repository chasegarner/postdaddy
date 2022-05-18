import { Button, Heading, HStack, IconButton } from "@chakra-ui/react";
import React from "react";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import { useMonthlyCalendar } from "@zach.codes/react-calendar";
import { getMonthFormat } from "../../utilities/date";
import { DateTime } from "luxon";
import { useUserInfo } from "../../context/UserInfoContext";

export function CalendarToolbar() {
  let { locale, currentMonth, onCurrentMonthChange } = useMonthlyCalendar();
  const userInfo = useUserInfo();
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
  if (!currentMonth) {
    return null;
  }
  return (
    <HStack mb={2} justify={"space-between"}>
      <Heading size={"xs"}>
        {getMonthFormat(DateTime.fromJSDate(currentMonth))}
      </Heading>
      <HStack>
        <Button
          variant={"ghost"}
          onClick={() =>
            onCurrentMonthChange(
              DateTime.local()
                .setZone(timezone)
                .setZone("local", { keepLocalTime: true })
                .toJSDate()
            )
          }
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

export function offsetDateByMonths(date: Date, offsetInMonths: number) {
  return DateTime.fromJSDate(date).plus({ month: offsetInMonths }).toJSDate();
}
