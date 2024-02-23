import "react-day-picker/dist/style.css";
import React, { useRef, useState } from "react";
import FocusTrap from "focus-trap-react";
import { DateRange, DayPicker } from "react-day-picker";
import { usePopper } from "react-popper";
import {
  Box,
  Button,
  ButtonProps,
  HStack,
  IconButton,
  Portal,
  Stack,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import { FiX } from "react-icons/fi";
import { ChevronDownIcon } from "@chakra-ui/icons";
import { useIsDesktop } from "../../../hooks/desktop";

export type DateMode = "past" | "future" | "all";

export interface RequiredDateRange {
  to: Date;
  from: Date;
}

interface Props {
  selectedRange: RequiredDateRange | undefined;
  onRangeChanged: (range: RequiredDateRange | undefined) => void;
  mode?: DateMode;
  size?: ButtonProps["size"];
  maxDays?: number;
}

export default function DateRangeFilterButton(props: Props) {
  const isDesktop = useIsDesktop();

  const [isPopperOpen, setIsPopperOpen] = useState(false);
  const [internalRange, setInternalRange] = useState<DateRange | undefined>({
    to: props.selectedRange?.to ?? undefined,
    from: props.selectedRange?.from ?? undefined,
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
    setInternalRange({
      to: props.selectedRange?.to ?? undefined,
      from: props.selectedRange?.from ?? undefined,
    });
  };

  const handleButtonClick = () => {
    setInternalRange({
      to: props.selectedRange?.to ?? undefined,
      from: props.selectedRange?.from ?? undefined,
    });
    setIsPopperOpen(true);
  };

  function onRangeChanged(theRange: DateRange | undefined) {
    setInternalRange(theRange);

    if (theRange === undefined) {
      props.onRangeChanged(undefined);
      return;
    }

    if (theRange.from !== undefined && theRange.to !== undefined) {
      const requiredRange: RequiredDateRange = {
        from: theRange.from,
        to: theRange.to,
      };
      props.onRangeChanged(requiredRange);
      closePopper();
    }
  }

  function formatDate() {
    if (props.selectedRange === undefined) {
      return "(none)";
    }

    const fromDate = makeShortDate(props.selectedRange.from);
    const toDate = makeShortDate(props.selectedRange.to);

    if (fromDate === toDate) {
      return fromDate;
    }

    return `${fromDate} - ${toDate}`;
  }

  let toDate: Date | undefined;
  let fromDate: Date | undefined;
  const defaultMonth: Date | undefined = internalRange?.from;

  if (props.mode === "all") {
    toDate = undefined;
    fromDate = undefined;
  } else if (props.mode === "future") {
    toDate = undefined;
    fromDate = new Date();
  } else if (props.mode === "past") {
    toDate = new Date();
    fromDate = undefined;
  }

  const popperContent = (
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
        </Box>
      </FocusTrap>
    </Portal>
  );
  if (props.selectedRange !== undefined) {
    return (
      <Box>
        <HStack ref={popperRef} spacing={0}>
          <Button
            borderRightRadius={0}
            colorScheme="blue"
            flex={1}
            onClick={handleButtonClick}
            size={props.size}
            pl={isDesktop ? undefined : 16}
          >
            {formatDate()}
          </Button>
          <IconButton
            minW={isDesktop ? 10 : 16}
            aria-label="Clear selection"
            borderLeft="1px"
            borderColor="whiteAlpha.300"
            borderLeftRadius={0}
            colorScheme="blue"
            icon={<FiX />}
            onClick={() => onRangeChanged(undefined)}
            size={props.size}
          />
        </HStack>
        {isPopperOpen && popperContent}
      </Box>
    );
  }
  return (
    <Box>
      <Stack direction="row" flexGrow={1} ref={popperRef}>
        <Button
          backgroundColor="transparent"
          borderColor="chakra-border-color"
          borderWidth="1px"
          flex={1}
          onClick={handleButtonClick}
          rightIcon={<ChevronDownIcon />}
          size={props.size}
        >
          Date range
        </Button>
      </Stack>
      {isPopperOpen && popperContent}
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
