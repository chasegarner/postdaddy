import {
  Box,
  Button,
  Divider,
  HStack,
  Select,
  SelectProps,
  Stack,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { HiSelector } from "react-icons/hi";
import { useSearchParams } from "react-router-dom";
import {
  favoriteSubreddit,
  getSubredditAttributes,
  GetSubredditAttributesResponse,
  getUserSubredditInfo,
  GetUserSubredditInfoResponse,
  unfavoriteSubreddit,
} from "../../api/subreddits";
import { SubredditAutoCompleteInput } from "../../components/SubredditAutoCompleteDropdown";
import { showApiError } from "../../context/NotificationContext";
import { useApplicationContext } from "../../context/UserInfoContext";
import { setPageTitle } from "../../utils";
import { SubredditSelectionInput } from "../../components/subreddit/SubredditSelectionInput";
import { LoadingView } from "../LoadingView";
import { NsfwDisabledView } from "./components/NsfwDisabledView";
import { ContentView } from "./ContentView";
import { getLastSubreddit, getLastTimePeriod } from "./shared";
import { StarButton } from "./StarButton";

interface Props {
  subreddit: string;
  period: string;
  setSubreddit: (subreddit: string) => void;
  setPeriod: (subreddit: string) => void;
}

export function ContentInspirationView() {
  const [searchParams, setSearchParams] = useSearchParams();

  React.useEffect(() => {
    if (searchParams.get("subreddit") === null) {
      searchParams.set("subreddit", getLastSubreddit());
      setSearchParams(searchParams);
    }
    if (searchParams.get("period") === null) {
      searchParams.set("period", getLastTimePeriod());
      setSearchParams(searchParams);
    }
  });

  const sr = searchParams.get("subreddit");
  if (!sr) {
    return null;
  }

  const pd = searchParams.get("period");
  if (!pd) {
    return null;
  }

  return (
    <_ContentInspirationView
      subreddit={sr}
      period={pd}
      setSubreddit={(subreddit) => {
        searchParams.set("subreddit", subreddit);
        setSearchParams(searchParams);
      }}
      setPeriod={(period) => {
        searchParams.set("period", period);
        setSearchParams(searchParams);
      }}
    />
  );
}

function _ContentInspirationView(props: Props) {
  const settings = useApplicationContext().user.settings;

  const [userSubredditInfo, setUserSubredditInfo] = React.useState<
    GetUserSubredditInfoResponse | undefined
  >();
  const [subredditAttributes, setSubredditAttributes] = React.useState<
    GetSubredditAttributesResponse | undefined
  >();

  const [viewLoading, setViewLoading] = React.useState(false);

  const toast = useToast();

  const shadow = useColorModeValue("md", "md-dark");

  async function getUserSubredditInfoCall() {
    if (userSubredditInfo !== undefined) {
      setUserSubredditInfo(undefined);
    }

    const [success, response] = await getUserSubredditInfo(props.subreddit);
    if (success) {
      setUserSubredditInfo(response);
    }
  }

  async function getSubredditAttributesCall() {
    const [success, response] = await getSubredditAttributes(props.subreddit);
    if (success) {
      setSubredditAttributes(response);
    }
  }

  React.useEffect(() => {
    // TODO: Restore when working on SR manager
    // getUserSubredditInfoCall();
    getSubredditAttributesCall();
  }, [props.period, props.subreddit]);

  React.useEffect(() => {
    setPageTitle(
      subredditAttributes ? `Inspiration: r/${props.subreddit}` : "Inspiration"
    );
  }, [props.subreddit]);

  const showContentView =
    settings.show_nsfw_in_inspiration === true ||
    (subredditAttributes !== undefined &&
      subredditAttributes.status === "ready" &&
      subredditAttributes.attributes.nsfw === false);
  const isViewBlocked =
    settings.show_nsfw_in_inspiration === false &&
    subredditAttributes !== undefined &&
    subredditAttributes.status === "ready" &&
    subredditAttributes.attributes.nsfw === true;

  return (
    <Stack>
      <Box
        backgroundColor={"bg-canvas"}
        zIndex={500}
        top={0}
        position={"sticky"}
        boxShadow={shadow}
      >
        <Box px={6} py={6}>
          <HStack justify={"space-between"}>
            <HStack spacing={"4"}>
              {/* <CategorySwitcherButton /> */}
              <SubredditSelectionInput
                initialValue={props.subreddit}
                buttonLabel="View Subreddit"
                isLoading={viewLoading}
                onSubmit={props.setSubreddit}
                size={{ base: "md", "2xl": "lg" }}
                showNsfw={settings.show_nsfw_in_autocomplete}
              />
            </HStack>
            <TimePeriodSelect
              initialValue={props.period}
              onSelect={props.setPeriod}
              size={{ base: "md", "2xl": "lg" }}
            />
            {userSubredditInfo !== undefined && (
              <HStack>
                <StarButton
                  variant={"highContrastOutline"}
                  initialState={userSubredditInfo.data.favorited}
                  aria-label={`Favorite r/${props.subreddit}`}
                  size="lg"
                  onOn={async () => {
                    const [success, response] = await favoriteSubreddit(
                      props.subreddit
                    );
                    if (success) {
                      return true;
                    } else {
                      showApiError(
                        toast,
                        "Failed to favorite Subreddit.",
                        response
                      );
                      return false;
                    }
                  }}
                  onOff={async () => {
                    const [success, response] = await unfavoriteSubreddit(
                      props.subreddit
                    );
                    if (success) {
                      return true;
                    } else {
                      showApiError(
                        toast,
                        "Failed to unfavorite Subreddit.",
                        response
                      );
                      return false;
                    }
                  }}
                />
              </HStack>
            )}
          </HStack>
        </Box>
        <Divider />
      </Box>
      <Box px={6} py={6}>
        {showContentView && (
          <ContentView
            subreddit={props.subreddit}
            period={props.period}
            onLoading={() => setViewLoading(true)}
            onComplete={() => setViewLoading(false)}
          />
        )}
        {!showContentView &&
          subredditAttributes?.status !== "ready" &&
          subredditAttributes?.status != "pending" && <LoadingView />}
        {isViewBlocked && <NsfwDisabledView />}
      </Box>
    </Stack>
  );
}

function CategorySwitcherButton() {
  return (
    <Button
      size={"lg"}
      variant={"highContrastOutline"}
      rightIcon={<HiSelector />}
    >
      Subreddit
    </Button>
  );
}

interface TimePeriodSelectProps {
  initialValue: string;
  onSelect: (value: string) => void;
  size?: SelectProps["size"];
}

function TimePeriodSelect(props: TimePeriodSelectProps) {
  return (
    <Select
      maxWidth={"48"}
      onChange={(e) => props.onSelect(e.target.value)}
      size={props.size}
      value={props.initialValue}
      bgColor="bg-surface"
    >
      <option value="month">Month</option>
      <option value="year">Year</option>
      <option value="all">All Time</option>
    </Select>
  );
}
