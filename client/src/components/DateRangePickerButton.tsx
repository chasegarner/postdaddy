import React, { useRef, useState } from "react";

import FocusTrap from "focus-trap-react";
import { DateRange, DayPicker } from "react-day-picker";
import { usePopper } from "react-popper";
import { Box, Button, Stack } from "@chakra-ui/react";
import { FaRegCalendarAlt } from "react-icons/fa";

interface Props {
  fromDate?: Date;
  toDate?: Date;
  onRangeChanged: (range: DateRange | undefined) => void;
}

export default function DateRangePickerButton(props: Props) {
  const [isPopperOpen, setIsPopperOpen] = useState(false);

  const popperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [popperElement, setPopperElement] = useState<HTMLDivElement | null>(
    null
  );

  const popper = usePopper(popperRef.current, popperElement, {
    placement: "bottom-start",
  });

  const closePopper = () => {
    setIsPopperOpen(false);
    buttonRef?.current?.focus();
  };

  const handleButtonClick = () => {
    setIsPopperOpen(true);
  };

  const [range, setRange] = useState<DateRange | undefined>(undefined);

  function onRangeChanged(theRange: DateRange | undefined) {
    setRange(theRange);
    props.onRangeChanged(theRange);
  }

  return (
    <Box>
      <Stack direction={"row"} ref={popperRef}>
        <Button
          backgroundColor={"transparent"}
          onClick={handleButtonClick}
          leftIcon={<FaRegCalendarAlt />}
        >
          <>
            {range?.from?.toISOString() ?? "(none)"}-
            {range?.to?.toISOString() ?? "(none)"}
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
          <div
            tabIndex={-1}
            style={{
              ...popper.styles["popper"],
              backgroundColor: "#FFF",
              zIndex: "1000",
            }}
            className="dialog-sheet"
            {...popper.attributes["popper"]}
            ref={setPopperElement}
            role="dialog"
          >
            <DayPicker
              initialFocus={isPopperOpen}
              mode="range"
              selected={range}
              onSelect={onRangeChanged}
              // min={1}
              // max={60}
              fromDate={props.fromDate}
              toDate={props.toDate}
              captionLayout="dropdown"
            />
          </div>
        </FocusTrap>
      )}
    </Box>
  );
}
