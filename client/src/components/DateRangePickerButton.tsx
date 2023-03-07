import React, { useRef, useState } from "react";

import FocusTrap from "focus-trap-react";
import { DateRange, DayPicker } from "react-day-picker";
import { usePopper } from "react-popper";
import {
  Box,
  Button,
  Stack,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import { FaRegCalendarAlt } from "react-icons/fa";
import { DateTime } from "luxon";

interface RequiredDateRange {
  to: Date;
  from: Date;
}

interface Props {
  fromDate: Date;
  toDate: Date;
  onRangeChanged: (range: RequiredDateRange) => void;
  footer?: (close: () => void) => React.ReactNode;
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
    null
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

  return (
    <Box>
      <Stack direction={"row"} ref={popperRef}>
        <Button
          backgroundColor={"transparent"}
          onClick={handleButtonClick}
          leftIcon={<FaRegCalendarAlt />}
          borderColor={"chakra-border-color"}
          borderWidth="1px"
        >
          <>
            {makeShortDate(props.fromDate)} - {makeShortDate(props.toDate)}
          </>
        </Button>
      </Stack>
      {isPopperOpen && (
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
            tabIndex={-1}
            backgroundColor={backgroundColor}
            style={{
              ...popper.styles["popper"],
              zIndex: "1000",
            }}
            className="dialog-sheet"
            {...popper.attributes["popper"]}
            ref={setPopperElement}
            role="dialog"
            boxShadow={boxShadow}
            borderRadius={"lg"}
          >
            <DayPicker
              numberOfMonths={numberOfMonths}
              initialFocus={isPopperOpen}
              mode="range"
              selected={internalRange}
              onSelect={onRangeChanged}
              captionLayout="dropdown"
            />
            {props.footer && (
              <Box pb="6" px="6">
                {props.footer(closePopper)}
              </Box>
            )}
          </Box>
        </FocusTrap>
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
