import React, { useRef, useState } from "react";

import FocusTrap from "focus-trap-react";
import { DateRange, DayPicker } from "react-day-picker";
import { usePopper } from "react-popper";
import {
  Box,
  Button,
  ButtonProps,
  Portal,
  Stack,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import { FaRegCalendarAlt } from "react-icons/fa";
import { DateTime } from "luxon";
import { differenceInCalendarDays } from "date-fns";

type DateMode = "past" | "future" | "all";

interface RequiredDateRange {
  to: Date;
  from: Date;
}

interface Props {
  fromDate: Date;
  toDate: Date;
  onRangeChanged: (range: RequiredDateRange) => void;
  footer?: (close: () => void) => React.ReactNode;
  mode?: DateMode;
  size?: ButtonProps["size"];
  maxDays?: number;
}

export default function DateRangePickerButton(props: Props) {
  const [isPopperOpen, setIsPopperOpen] = useState(false);
  const [internalRange, setInternalRange] = useState<DateRange | undefined>({
    to: props.toDate,
    from: props.fromDate,
  });

  const popperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [popperElement, setPopperElement] = useState<HTMLDivElement | null>(
    null,
  );

  const popper = usePopper(popperRef.current, popperElement, {
    placement: "bottom-start",
  });

  const backgroundColor = useColorModeValue("white", "gray.800");
  const boxShadow = useColorModeValue("sm", "sm-dark");
  const numberOfMonths = useBreakpointValue({ base: 1, lg: 2 }, { ssr: false });

  const closePopper = () => {
    setIsPopperOpen(false);
    buttonRef?.current?.focus();
    setInternalRange({ to: props.toDate, from: props.fromDate });
  };

  const handleButtonClick = () => {
    setInternalRange({ to: props.toDate, from: props.fromDate });
    setIsPopperOpen(true);
  };

  function onRangeChanged(theRange: DateRange | undefined) {
    setInternalRange(theRange);

    if (
      theRange !== undefined &&
      theRange.from !== undefined &&
      theRange.to !== undefined
    ) {
      const requiredRange: RequiredDateRange = {
        from: theRange.from,
        to: theRange.to,
      };
      props.onRangeChanged(requiredRange);
    }
  }

  let hiddenFunction: ((date: Date) => boolean) | undefined;
  let toDate: Date | undefined;
  let fromDate: Date | undefined;
  const defaultMonth: Date | undefined = internalRange?.from;

  if (props.mode === "all") {
    hiddenFunction = undefined;
    toDate = undefined;
    fromDate = undefined;
  } else if (props.mode === "future") {
    hiddenFunction = isPastDate;
    toDate = undefined;
    fromDate = new Date();
  } else if (props.mode === "past") {
    hiddenFunction = isFutureDate;
    toDate = new Date();
    fromDate = undefined;
  }

  return (
    <Box>
      <Stack direction="row" ref={popperRef}>
        <Button
          backgroundColor="transparent"
          borderColor="chakra-border-color"
          borderWidth="1px"
          leftIcon={<FaRegCalendarAlt />}
          onClick={handleButtonClick}
          size={props.size}
        >
          <>
            {makeShortDate(props.fromDate)} - {makeShortDate(props.toDate)}
          </>
        </Button>
      </Stack>
      {isPopperOpen && (
        <Portal>
          <FocusTrap
            active
            focusTrapOptions={{
              initialFocus: false,
              allowOutsideClick: true,
              clickOutsideDeactivates: true,
              onDeactivate: closePopper,
            }}
          >
            <Box
              backgroundColor={backgroundColor}
              className="dialog-sheet"
              style={{
                ...popper.styles["popper"],
              }}
              tabIndex={-1}
              {...popper.attributes["popper"]}
              borderRadius="lg"
              boxShadow={boxShadow}
              ref={setPopperElement}
              role="dialog"
            >
              <DayPicker
                captionLayout="dropdown"
                defaultMonth={defaultMonth}
                fromDate={fromDate}
                initialFocus={isPopperOpen}
                max={props.maxDays}
                mode="range"
                numberOfMonths={numberOfMonths}
                onSelect={onRangeChanged}
                pagedNavigation
                selected={internalRange}
                toDate={toDate}
              />
              {props.footer && (
                <Box pb="6" px="6">
                  {props.footer(closePopper)}
                </Box>
              )}
            </Box>
          </FocusTrap>
        </Portal>
      )}
    </Box>
  );
}

function makeShortDate(date: Date | undefined) {
  return date
    ? DateTime.fromJSDate(date)
        .setLocale(navigator.language)
        .toLocaleString(DateTime.DATE_SHORT)
    : "(none)";
}

function isPastDate(date: Date) {
  return differenceInCalendarDays(date, new Date()) < 0;
}

function isFutureDate(date: Date) {
  return differenceInCalendarDays(date, new Date()) > 0;
}
