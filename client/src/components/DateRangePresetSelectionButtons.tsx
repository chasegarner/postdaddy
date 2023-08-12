import { Button, ButtonProps, HStack } from "@chakra-ui/react";
import React from "react";
import { useDatePreferences } from "../context/UserInfoContext";
import { DateRange, getOffsetDateRangeFromToday } from "../utilities/date";

interface Props {
  dateRange: DateRange;
  buttonSize: ButtonProps["size"];
  onSelect: (dateRange: DateRange) => void;
}

export function DateRangePresetSelectionButtons(props: Props) {
  const { timezone } = useDatePreferences();

  const dateRanges = React.useMemo(
    () => ({
      lastSevenDayRange: getOffsetDateRangeFromToday(-6, timezone),
      lastThirtyDayRange: getOffsetDateRangeFromToday(-29, timezone),
      lastNinetyDayRange: getOffsetDateRangeFromToday(-89, timezone),
    }),
    [timezone],
  );

  function getColorScheme(range: DateRange) {
    return isEqualDateRange(range, props.dateRange) ? "blue" : "gray";
  }

  return (
    <HStack>
      <DateRangeButton
        label="Last 7 days"
        colorScheme={getColorScheme(dateRanges.lastSevenDayRange)}
        buttonSize={props.buttonSize}
        onClick={() => props.onSelect(dateRanges.lastSevenDayRange)}
      />
      <DateRangeButton
        label="Last 30 days"
        colorScheme={getColorScheme(dateRanges.lastThirtyDayRange)}
        buttonSize={props.buttonSize}
        onClick={() => props.onSelect(dateRanges.lastThirtyDayRange)}
      />
      <DateRangeButton
        label="Last 90 days"
        colorScheme={getColorScheme(dateRanges.lastNinetyDayRange)}
        buttonSize={props.buttonSize}
        onClick={() => props.onSelect(dateRanges.lastNinetyDayRange)}
      />
    </HStack>
  );
}

function isEqualDateRange(a: DateRange, b: DateRange) {
  return a.start === b.start && a.end === b.end;
}

interface DateRangeButtonProps {
  label: string;
  colorScheme: string;
  buttonSize: ButtonProps["size"];
  onClick: () => void;
}

function DateRangeButton(props: DateRangeButtonProps) {
  return (
    <Button
      colorScheme={props.colorScheme}
      size={props.buttonSize}
      onClick={props.onClick}
    >
      {props.label}
    </Button>
  );
}
