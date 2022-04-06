import React, { ChangeEventHandler, useRef, useState } from "react";

import { format, isValid, parse } from "date-fns";
import FocusTrap from "focus-trap-react";
import { DayPicker } from "react-day-picker";
import { usePopper } from "react-popper";
import { Box, IconButton, Input, Stack } from "@chakra-ui/react";
import { FiCalendar } from "react-icons/fi";

interface Props {
  id: string;
  value: Date | undefined;
  onDateChange: (date: Date | undefined) => void;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
}

export default function DatePickerInput(props: Props) {
  const [textValue, setTextValue] = useState(
    props.value !== undefined ? format(props.value, "y-MM-dd") : ""
  );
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

  const handleInputChange: ChangeEventHandler<HTMLInputElement> = (e) => {
    const { value } = e.currentTarget;
    const date = parse(value, "y-MM-dd", new Date());
    if (isValid(date)) {
      setTextValue(value);
      props.onDateChange(date);
    } else {
      setTextValue(value);
      props.onDateChange(undefined);
    }
  };

  const handleButtonClick = () => {
    setIsPopperOpen(true);
  };

  const handleDaySelect = (date?: Date) => {
    if (date) {
      setTextValue(format(date, "y-MM-dd"));
      props.onDateChange(date);
      closePopper();
    } else {
      props.onDateChange(undefined);
    }
  };

  const today = new Date();
  const fiveYearsFromNow = new Date(
    new Date().setFullYear(today.getFullYear() + 5)
  );

  return (
    <Box>
      <Stack direction={"row"} ref={popperRef}>
        <Input
          id={props.id}
          placeholder={format(new Date(), "y-MM-dd")}
          value={textValue}
          onChange={(e) => setTextValue(e.target.value)}
          onBlur={(event) => {
            handleInputChange(event);
            props.onBlur?.(event);
          }}
          className="input-reset pa2 ma2 bg-white black ba"
        />
        <IconButton
          ref={buttonRef}
          icon={<FiCalendar fontSize="1.25rem" />}
          variant="solid"
          aria-label="Pick a date"
          onClick={handleButtonClick}
        />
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
              mode="single"
              defaultMonth={props.value}
              selected={props.value}
              onSelect={handleDaySelect}
              fromDate={today}
              toDate={fiveYearsFromNow}
              captionLayout="dropdown"
            />
          </div>
        </FocusTrap>
      )}
    </Box>
  );
}
