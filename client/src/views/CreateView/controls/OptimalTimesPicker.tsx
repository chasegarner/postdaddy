import {
  Button,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Tooltip,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FaMagic } from "react-icons/fa";

interface Props {
  date: Date | undefined;
  subreddit: string | undefined;
  onTimeChange: (hour: number, minute: number) => void;
}

// TODO: Display an error message for private subreddits

export function OptimalTimesPicker(props: Props) {
  const [bestTimes, setBestTimes] = React.useState<string[] | undefined>(
    undefined
  );
  const [timeSelected, setTimeSelected] = React.useState(false);

  const isDisabled = props.date === undefined || props.subreddit === "";
  const bestTimesButton = (
    <Button
      colorScheme={timeSelected ? "purple" : "gray"}
      disabled={isDisabled}
      leftIcon={<FaMagic />}
    >
      Best times
    </Button>
  );

  if (isDisabled) {
    return (
      <Tooltip
        label="Select a subreddit and a date to select from best times"
        hasArrow
      >
        <span>{bestTimesButton}</span>
      </Tooltip>
    );
  }

  const formattedDate = DateTime.fromJSDate(props.date!).toLocaleString(
    DateTime.DATE_FULL
  );

  return (
    <Popover placement="left">
      <PopoverTrigger>{bestTimesButton}</PopoverTrigger>
      <PopoverContent>
        <PopoverArrow />
        <PopoverHeader>Best times for {formattedDate}</PopoverHeader>
        <PopoverBody>Blah, blah</PopoverBody>
      </PopoverContent>
    </Popover>
  );
}
