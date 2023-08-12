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
  Portal,
  Stack,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import { FaCalendarAlt } from "react-icons/fa";

interface Props
  extends Omit<
    InputProps,
    | "value"
    | "onChange"
    | "onClick"
    | "onBlur"
    | "placeholder"
    | "ref"
    | "className"
    | "id"
  > {
  id: string;
  value: Date | undefined;
  fromDate: Date;
  toDate: Date;
  onDateChange: (date: Date | undefined) => void;
}

export default function DatePickerInput(props: Props) {
  const { id, value, fromDate, toDate, onDateChange, ...inputProps } = props;

  const [textValue, setTextValue] = useState("");
  const [isPopperOpen, setIsPopperOpen] = useState(false);
  const [isEnteringManually, setIsEnteringManually] = useState(false);

  const popperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [popperElement, setPopperElement] = useState<HTMLDivElement | null>(
    null,
  );

  const numberOfMonths = useBreakpointValue({ base: 1, lg: 2 }, { ssr: false });

  const backgroundColor = useColorModeValue("white", "gray.800");
  const boxShadow = useColorModeValue("sm", "sm-dark");

  React.useEffect(() => {
    if (value !== undefined) {
      const theDate = DateTime.fromJSDate(value);
      setTextValue(theDate.toLocaleString(DateTime.DATE_FULL));
    } else {
      if (!isEnteringManually) {
        setTextValue("");
      }
    }
  }, [value]);

  const popper = usePopper(popperRef.current, popperElement, {
    placement: "bottom-start",
  });

  const closePopper = () => {
    setIsPopperOpen(false);
    inputRef.current?.focus();
  };

  const handleInputChange: ChangeEventHandler<HTMLInputElement> = (e) => {
    setIsEnteringManually(true);
    const { value } = e.currentTarget;
    const theDate = attemptParseDate(value);
    if (theDate) {
      onDateChange(theDate.toJSDate());
    } else {
      onDateChange(undefined);
    }
    setTextValue(value);
  };

  function attemptParseDate(potentialDate: string) {
    const shortDate = DateTime.fromFormat(
      potentialDate,
      DateTime.parseFormatForOpts(DateTime.DATE_SHORT) ?? "",
    );
    if (shortDate.isValid) {
      return shortDate;
    }
    const longDate = DateTime.fromFormat(
      potentialDate,
      DateTime.parseFormatForOpts(DateTime.DATE_FULL) ?? "",
    );
    if (longDate.isValid) {
      return longDate;
    }
    return undefined;
  }

  function handleInputBlur(e: any) {
    if (isEnteringManually && value) {
      setIsEnteringManually(false);
    }
  }

  const openPopper = () => {
    setIsPopperOpen(true);
  };

  const handleDaySelect = (date?: Date) => {
    onDateChange(date);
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
              onClick={openPopper}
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
            onClick={openPopper}
            onChange={(e) => handleInputChange(e)}
            onKeyDown={(e) => e.key === "Tab" && closePopper()}
            onBlur={(event) => {
              handleInputBlur(event);
            }}
            className="input-reset pa2 ma2 bg-white black ba"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck="false"
          />
        </InputGroup>
      </Stack>
      {isPopperOpen && (
        <Portal>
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
              zIndex={"popover"}
              tabIndex={-1}
              backgroundColor={backgroundColor}
              style={{
                ...popper.styles["popper"],
              }}
              className="dialog-sheet"
              {...popper.attributes["popper"]}
              ref={setPopperElement}
              role="dialog"
              boxShadow={boxShadow}
            >
              <DayPicker
                numberOfMonths={numberOfMonths}
                mode="single"
                defaultMonth={value}
                selected={value}
                onSelect={handleDaySelect}
                fromDate={fromDate}
                toDate={toDate}
              />
            </Box>
          </FocusTrap>
        </Portal>
      )}
    </Box>
  );
}
