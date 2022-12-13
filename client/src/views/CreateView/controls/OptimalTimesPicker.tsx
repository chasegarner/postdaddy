import {
  Button,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Stack,
  Text,
  Tooltip,
  useDisclosure,
  useInterval,
  useToast,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { FaMagic } from "react-icons/fa";
import {
  CondensedBestTime,
  getSubredditBestTimes,
} from "../../../api/subreddits";
import { showApiError } from "../../../context/NotificationContext";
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
  | "loaded";

export function OptimalTimesPicker(props: Props) {
  const [bestTimes, setBestTimes] = React.useState<
    CondensedBestTime[][] | undefined
  >(undefined);
  const [state, setState] = React.useState<ComponentState>("uninitialized");

  const { isOpen, onToggle, onClose } = useDisclosure();

  const toast = useToast();
  const userInfo = useUserInfo();
  const use24HourTime =
    userInfo.state.userInfo.settings?.use_24_hour_time ?? false;

  async function loadNewBestTimes() {
    setBestTimes(undefined);

    if (!props.subreddit || !props.date) {
      setState("uninitialized");
      return;
    }

    setState("loading");
    const [success, response] = await getSubredditBestTimes(props.subreddit);

    if (!success || response.status === "failed") {
      setState("error");
      showApiError(
        toast,
        "Failed to load best time suggestions",
        !success ? response : (response as any).reason
      );
      return;
    }

    if (response.status === "ready") {
      setState("loaded");
      setBestTimes(response.times);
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
      disabled={state !== "loaded"}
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
    return (
      <Tooltip
        label="Select a subreddit and a date to select from best times"
        hasArrow
      >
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
  );
}

function formatTime(time: CondensedBestTime, use24HourTime: boolean) {
  const hour = `${time.h}`.padStart(2, "0");
  const minute = `${time.m}`.padStart(2, "0");
  return DateTime.fromISO(`${hour}:${minute}`).toLocaleString(
    use24HourTime ? DateTime.TIME_24_SIMPLE : DateTime.TIME_SIMPLE
  );
}
