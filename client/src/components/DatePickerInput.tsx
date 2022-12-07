import React, { ChangeEventHandler, useRef, useState } from "react";

import FocusTrap from "focus-trap-react";
import { DayPicker } from "react-day-picker";
import { usePopper } from "react-popper";
import {
  Box,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputProps,
  Stack,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import { FaCalendarAlt } from "react-icons/fa";

interface Props extends Omit<InputProps, "value" | "onBlur"> {
  id: string;
  initialValue: Date | undefined;
  fromDate: Date;
  toDate: Date;
  onDateChange: (date: Date | undefined) => void;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
}

export default function DatePickerInput(props: Props) {
  const {
    id,
    initialValue,
    fromDate,
    toDate,
    onDateChange,
    onBlur,
    ...inputProps
  } = props;

  const [dateValue, setDateValue] = React.useState<DateTime | undefined>();
  const [textValue, setTextValue] = useState("");
  const [isPopperOpen, setIsPopperOpen] = useState(false);

  const popperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [popperElement, setPopperElement] = useState<HTMLDivElement | null>(
    null
  );

  const numberOfMonths = useBreakpointValue({ base: 1, lg: 2 });

  const backgroundColor = useColorModeValue("white.800", "gray.800");

  React.useEffect(() => {
    if (initialValue !== undefined) {
      const theDate = DateTime.fromJSDate(initialValue);
      setDateValue(theDate);
      setTextValue(theDate.toLocaleString(DateTime.DATE_FULL));
    }
  }, []);

  const popper = usePopper(popperRef.current, popperElement, {
    placement: "bottom-start",
  });

  const closePopper = () => {
    setIsPopperOpen(false);
    inputRef.current?.focus();
  };

  const handleInputChange: ChangeEventHandler<HTMLInputElement> = (e) => {
    const { value } = e.currentTarget;
    const theDate = DateTime.fromFormat(
      value,
      DateTime.parseFormatForOpts(DateTime.DATE_SHORT) ?? ""
    );
    setTextValue(value);
    if (theDate.isValid) {
      setDateValue(theDate);
      onDateChange(theDate.toJSDate());
    } else {
      setDateValue(undefined);
      onDateChange(undefined);
    }
  };

  function handleInputBlur(e: any) {
    if (dateValue) {
      setTextValue(dateValue.toLocaleString(DateTime.DATE_FULL));
    }
  }

  const handleButtonClick = () => {
    setIsPopperOpen(true);
  };

  const handleDaySelect = (date?: Date) => {
    if (date) {
      const theDate = DateTime.fromJSDate(date);
      setDateValue(theDate);
      setTextValue(theDate.toLocaleString(DateTime.DATE_FULL));
      onDateChange(date);
    } else {
      setTextValue("");
      onDateChange(date);
    }
    closePopper();
  };

  return (
    <Box>
      <Stack direction={"row"} ref={popperRef}>
        <InputGroup size={inputProps.size}>
          <InputLeftElement>
            <IconButton
              icon={<FaCalendarAlt />}
              h="1.75rem"
              variant="ghost"
              aria-label="Pick a date"
              onClick={handleButtonClick}
              size={inputProps.size}
            />
          </InputLeftElement>
          <Input
            {...inputProps}
            ref={inputRef}
            id={id}
            placeholder={
              DateTime.parseFormatForOpts(DateTime.DATE_SHORT) ?? undefined
            }
            value={textValue}
            onClick={handleButtonClick}
            onChange={(e) => handleInputChange(e)}
            onKeyDown={(e) => e.key === "Tab" && closePopper()}
            onBlur={(event) => {
              handleInputBlur(event);
              onBlur?.(event);
            }}
            className="input-reset pa2 ma2 bg-white black ba"
          />
        </InputGroup>
      </Stack>
      {isPopperOpen && (
        <FocusTrap
          active
          focusTrapOptions={{
            initialFocus: inputRef.current ?? false,
            allowOutsideClick: true,
            clickOutsideDeactivates: true,
            returnFocusOnDeactivate: false,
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
          >
            <DayPicker
              numberOfMonths={numberOfMonths}
              mode="single"
              defaultMonth={initialValue}
              selected={initialValue}
              onSelect={handleDaySelect}
              fromDate={fromDate}
              toDate={toDate}
            />
          </Box>
        </FocusTrap>
      )}
    </Box>
  );
}
