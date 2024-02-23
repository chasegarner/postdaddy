import "react-day-picker/dist/style.css";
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
    if (value === undefined) {
      if (!isEnteringManually) {
        setTextValue("");
      }
    } else {
      const theDate = DateTime.fromJSDate(value);
      setTextValue(theDate.toLocaleString(DateTime.DATE_FULL));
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

  function handleInputBlur(_e: any) {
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
      <Stack direction="row" ref={popperRef}>
        <InputGroup size={inputProps.size}>
          <InputLeftElement>
            <IconButton
              aria-label="Pick a date"
              h="1.75rem"
              icon={<FaCalendarAlt />}
              onClick={openPopper}
              size={inputProps.size}
              variant="ghost"
            />
          </InputLeftElement>
          <Input
            {...inputProps}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="input-reset pa2 ma2 bg-white black ba"
            id={id}
            onBlur={(event) => {
              handleInputBlur(event);
            }}
            onChange={(e) => handleInputChange(e)}
            onClick={openPopper}
            onKeyDown={(e) => e.key === "Tab" && closePopper()}
            placeholder={
              DateTime.parseFormatForOpts(DateTime.DATE_SHORT) ?? undefined
            }
            ref={inputRef}
            spellCheck="false"
            value={textValue}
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
              backgroundColor={backgroundColor}
              className="dialog-sheet"
              style={{
                ...popper.styles["popper"],
              }}
              tabIndex={-1}
              zIndex="popover"
              {...popper.attributes["popper"]}
              boxShadow={boxShadow}
              ref={setPopperElement}
              role="dialog"
            >
              <DayPicker
                defaultMonth={value}
                fromDate={fromDate}
                mode="single"
                numberOfMonths={numberOfMonths}
                onSelect={handleDaySelect}
                selected={value}
                toDate={toDate}
              />
            </Box>
          </FocusTrap>
        </Portal>
      )}
    </Box>
  );
}
