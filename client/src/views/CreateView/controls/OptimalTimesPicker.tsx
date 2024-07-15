import {
  Box,
  BoxProps,
  Button,
  ButtonProps,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Portal,
  Stack,
  Tooltip,
  useDisclosure,
  useInterval,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FaMagic } from "react-icons/fa";
import {
  CondensedBestTime,
  getSubredditBestTimes,
} from "../../../api/subreddits";
import { useDatePreferences } from "../../../context/ApplicationStateContext";
import { SubredditAccessError } from "../../../model/validation";

interface Props {
  date: Date | undefined;
  subreddit: string | undefined;
  currentHour?: number;
  currentMinute?: number;
  bestTimeUsed: boolean;
  onTimeChange: (hour: number, minute: number) => void;
  boxProps?: BoxProps;
  buttonProps?: ButtonProps;
}

type ComponentState =
  | "uninitialized"
  | "loading"
  | "waiting"
  | "error"
  | "unavailable"
  | "loaded"
  | "indexing_disabled";

export function OptimalTimesPicker(props: Props) {
  const [bestTimes, setBestTimes] = React.useState<
    CondensedBestTime[][] | undefined
  >(undefined);
  const [state, setState] = React.useState<ComponentState>("uninitialized");
  const [failedReason, setFailedReason] = React.useState<
    SubredditAccessError | undefined
  >();

  const { isOpen, onToggle, onClose } = useDisclosure();

  const { use24HourTime } = useDatePreferences();

  async function loadNewBestTimes() {
    setBestTimes(undefined);
    setFailedReason(undefined);

    if (!props.subreddit || !props.date) {
      setState("uninitialized");
      return;
    }

    setState("loading");
    const [success, response] = await getSubredditBestTimes(props.subreddit);

    if (!success) {
      setState("error");
      return;
    }

    if (response.status === "ready") {
      setState("loaded");
      setBestTimes(response.times);
    } else if (response.status === "failed") {
      setState("unavailable");
      setFailedReason(response.reason);
    } else if (response.status === "unavailable") {
      setState("indexing_disabled");
    } else {
      setState("waiting");
    }
  }

  React.useEffect(() => {
    loadNewBestTimes();
  }, [props.subreddit, props.date]);

  const bestTimesButton = (
    <Button
      colorScheme={props.bestTimeUsed ? "purple" : "gray"}
      isDisabled={state !== "loaded"}
      isLoading={state === "loading" || state === "waiting"}
      leftIcon={<FaMagic />}
      loadingText="Best times"
      onClick={onToggle}
      {...props.buttonProps}
    >
      Best times
    </Button>
  );
  useInterval(loadNewBestTimes, state === "waiting" ? 5000 : null);

  if (
    state !== "loaded" ||
    props.date === undefined ||
    props.subreddit === undefined
  ) {
    let statusMessage: string;
    switch (state) {
      case "unavailable":
        statusMessage = `Best times unavailable: r/${props.subreddit} ${
          failedToLoadMessages[failedReason ?? "other"]
        }`;
        break;
      case "error":
        statusMessage = "Failed to load";
        break;
      case "loading":
      case "waiting":
        statusMessage = "Loading...";
        break;
      case "indexing_disabled":
        statusMessage = "Indexing is disabled";
        break;
      default:
        statusMessage =
          "Select a subreddit and a date to select from best times";
    }
    return (
      <Tooltip label={statusMessage}>
        <span>{bestTimesButton}</span>
      </Tooltip>
    );
  }

  const formattedDate = DateTime.fromJSDate(props.date).toLocaleString(
    DateTime.DATE_FULL,
  );

  // Make Monday day 0
  const dayOfWeek = (props.date.getDay() + 6) % 7;

  return (
    <Box {...props.boxProps}>
      <Popover
        closeOnBlur
        isOpen={isOpen}
        onClose={onClose}
        // TODO
        placement="top"
        returnFocusOnClose={false}
      >
        <PopoverTrigger>{bestTimesButton}</PopoverTrigger>
        <Portal>
          <PopoverContent>
            <PopoverArrow />
            <PopoverHeader>Best times for {formattedDate}</PopoverHeader>
            <PopoverBody>
              <Stack>
                {bestTimes![dayOfWeek]?.map((time, index) => {
                  const timeString = formatTime(time, use24HourTime);
                  const isSelected =
                    props.bestTimeUsed &&
                    props.currentHour === time.h &&
                    props.currentMinute === time.m;
                  // TODO: If date is today, and time is passed, filter it
                  return (
                    <Button
                      colorScheme={isSelected ? "purple" : "gray"}
                      key={timeString}
                      onClick={() => {
                        props.onTimeChange(time.h, time.m);
                        onClose();
                      }}
                    >
                      #{index + 1}: {timeString}
                    </Button>
                  );
                })}
              </Stack>
            </PopoverBody>
          </PopoverContent>
        </Portal>
      </Popover>
    </Box>
  );
}

const failedToLoadMessages: Record<SubredditAccessError, string> = {
  no_exist: "does not exist",
  quarantined: "is quarantined",
  private: "is private",
  banned: "is banned",
  other: "failed to load",
  user: "cannot be analyzed",
  reddit_error: "failed to load. Reddit is probably down.",
} as const;

function formatTime(time: CondensedBestTime, use24HourTime: boolean) {
  const hour = `${time.h}`.padStart(2, "0");
  const minute = `${time.m}`.padStart(2, "0");
  return DateTime.fromISO(`${hour}:${minute}`).toLocaleString(
    use24HourTime ? DateTime.TIME_24_SIMPLE : DateTime.TIME_SIMPLE,
  );
}
