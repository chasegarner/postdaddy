import { Button, ButtonProps, HStack } from "@chakra-ui/react";
import React from "react";
import { useDatePreferences } from "../context/ApplicationStateContext";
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
        buttonSize={props.buttonSize}
        colorScheme={getColorScheme(dateRanges.lastSevenDayRange)}
        label="Last 7 days"
        onClick={() => props.onSelect(dateRanges.lastSevenDayRange)}
      />
      <DateRangeButton
        buttonSize={props.buttonSize}
        colorScheme={getColorScheme(dateRanges.lastThirtyDayRange)}
        label="Last 30 days"
        onClick={() => props.onSelect(dateRanges.lastThirtyDayRange)}
      />
      <DateRangeButton
        buttonSize={props.buttonSize}
        colorScheme={getColorScheme(dateRanges.lastNinetyDayRange)}
        label="Last 90 days"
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
      onClick={props.onClick}
      size={props.buttonSize}
    >
      {props.label}
    </Button>
  );
}
