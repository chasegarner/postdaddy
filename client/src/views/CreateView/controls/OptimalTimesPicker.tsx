import {
  Box,
  Button,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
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
  GetSubredditTimesFailedReason,
} from "../../../api/subreddits";
import { useUserInfo } from "../../../context/UserInfoContext";

interface Props {
  date: Date | undefined;
  subreddit: string | undefined;
  currentHour: number;
  currentMinute: number;
  bestTimeUsed: boolean;
  onTimeChange: (hour: number, minute: number) => void;
}

// TODO: Display an error message for private subreddits

type ComponentState =
  | "uninitialized"
  | "loading"
  | "waiting"
  | "error"
  | "unavailable"
  | "loaded";

export function OptimalTimesPicker(props: Props) {
  const [bestTimes, setBestTimes] = React.useState<
    CondensedBestTime[][] | undefined
  >(undefined);
  const [state, setState] = React.useState<ComponentState>("uninitialized");
  const [failedReason, setFailedReason] = React.useState<
    GetSubredditTimesFailedReason | undefined
  >();

  const { isOpen, onToggle, onClose } = useDisclosure();

  const userInfo = useUserInfo();
  const use24HourTime =
    userInfo.state.userInfo.settings?.use_24_hour_time ?? false;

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
      console.error("Failed to load best time suggestions: %s", response);
      return;
    }

    if (response.status === "ready") {
      setState("loaded");
      setBestTimes(response.times);
    } else if (response.status === "failed") {
      setState("unavailable");
      setFailedReason(response.reason);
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
      leftIcon={<FaMagic />}
      isLoading={state === "loading" || state === "waiting"}
      loadingText={"Best times"}
      onClick={onToggle}
    >
      Best times
    </Button>
  );

  useInterval(loadNewBestTimes, state === "waiting" ? 5_000 : null);

  if (
    state !== "loaded" ||
    props.date === undefined ||
    props.subreddit === undefined
  ) {
    let statusMessage: string;
    switch (state) {
      case "unavailable":
        statusMessage = `Best times unavailable: r/${props.subreddit} ${
          failedToLoadMessages[failedReason ?? "error"]
        }`;
        break;
      case "error":
        statusMessage = "Failed to load";
        break;
      case "loading":
      case "waiting":
        statusMessage = "Loading...";
        break;
      default:
        statusMessage =
          "Select a subreddit and a date to select from best times";
    }
    return (
      <Tooltip label={statusMessage} hasArrow>
        <span>{bestTimesButton}</span>
      </Tooltip>
    );
  }

  const formattedDate = DateTime.fromJSDate(props.date).toLocaleString(
    DateTime.DATE_FULL
  );

  // Make Monday day 0
  const dayOfWeek = (props.date.getDay() + 6) % 7;

  return (
    <Box zIndex={1001}>
      <Popover
        returnFocusOnClose={false}
        isOpen={isOpen}
        onClose={onClose}
        closeOnBlur={true}
        placement="left"
      >
        <PopoverTrigger>{bestTimesButton}</PopoverTrigger>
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
      </Popover>
    </Box>
  );
}

const failedToLoadMessages: Record<GetSubredditTimesFailedReason, string> = {
  no_exist: "does not exist",
  quarantined: "is quarantined",
  private: "is private",
  banned: "is banned",
  error: "failed to load",
} as const;

function formatTime(time: CondensedBestTime, use24HourTime: boolean) {
  const hour = `${time.h}`.padStart(2, "0");
  const minute = `${time.m}`.padStart(2, "0");
  return DateTime.fromISO(`${hour}:${minute}`).toLocaleString(
    use24HourTime ? DateTime.TIME_24_SIMPLE : DateTime.TIME_SIMPLE
  );
}
