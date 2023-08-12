import {
  Box,
  Button,
  Divider,
  HStack,
  Stack,
  useColorModeValue,
  useInterval,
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
import { showApiError } from "../../context/NotificationContext";
import { useApplicationContext } from "../../context/UserInfoContext";
import { setPageTitle } from "../../utils";
import { SubredditSelectionInput } from "../../components/subreddit/SubredditSelectionInput";
import { NsfwDisabledView } from "./components/NsfwDisabledView";
import { ContentView } from "./ContentView";
import { StarButton } from "./StarButton";
import {
  Period,
  TimePeriodSelectMenu,
} from "./components/TimePeriodSelectMenu";
import { FlexLoadingView } from "../LoadingView";
import { useIsDesktop } from "../../hooks/desktop";

interface Props {
  subreddit: string;
  period: Period;
  setSubreddit: (subreddit: string) => void;
  setPeriod: (subreddit: Period) => void;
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
      period={pd as Period}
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
  const isDesktop = useIsDesktop();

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
    setSubredditAttributes(undefined);
    const [success, response] = await getSubredditAttributes(props.subreddit);
    if (success) {
      setSubredditAttributes(response);
      if (
        settings.show_nsfw_in_inspiration === false &&
        response.status === "ready" &&
        response.attributes.nsfw === true
      ) {
        setViewLoading(false);
      }
    }
  }

  React.useEffect(() => {
    setLastTimePeriod(props.period);
  }, [props.period]);

  React.useEffect(() => {
    // TODO (PD-12): Restore when working on SR manager
    // getUserSubredditInfoCall();
    getSubredditAttributesCall();
    setViewLoading(true);
  }, [props.subreddit]);

  React.useEffect(() => {
    if (subredditAttributes && subredditAttributes.status === "ready") {
      const displayName = subredditAttributes.attributes.display_name;
      setLastSubreddit(displayName);
      setPageTitle(`Inspiration: r/${displayName}`);
    } else {
      setPageTitle("Inspiration");
    }
  }, [subredditAttributes?.status]);

  const showContentView =
    settings.show_nsfw_in_inspiration === true ||
    (subredditAttributes?.status === "ready" &&
      subredditAttributes.attributes.nsfw === false) ||
    subredditAttributes?.status === "failed";
  const isViewBlocked =
    settings.show_nsfw_in_inspiration === false &&
    subredditAttributes !== undefined &&
    subredditAttributes.status === "ready" &&
    subredditAttributes.attributes.nsfw === true;

  return (
    <Stack flex={1}>
      <Box
        backgroundColor={"bg-canvas"}
        zIndex={1}
        top={isDesktop ? 0 : "64px"}
        position={"sticky"}
        boxShadow={shadow}
      >
        <Box px={6} py={6}>
          <Stack
            spacing={4}
            align={"center"}
            direction={isDesktop ? "row" : "row-reverse"}
            justify={"space-between"}
          >
            <HStack spacing={"4"}>
              {/* <CategorySwitcherButton /> */}
              <LocalStateSubredditSelectionInput
                viewLoading={viewLoading}
                setSubreddit={props.setSubreddit}
                subreddit={props.subreddit}
              />
            </HStack>
            <TimePeriodSelectMenu
              selectedPeriod={props.period}
              onPeriodSelect={props.setPeriod}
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
                      props.subreddit,
                    );
                    if (success) {
                      return true;
                    } else {
                      showApiError(
                        toast,
                        "Failed to favorite Subreddit.",
                        response,
                      );
                      return false;
                    }
                  }}
                  onOff={async () => {
                    const [success, response] = await unfavoriteSubreddit(
                      props.subreddit,
                    );
                    if (success) {
                      return true;
                    } else {
                      showApiError(
                        toast,
                        "Failed to unfavorite Subreddit.",
                        response,
                      );
                      return false;
                    }
                  }}
                />
              </HStack>
            )}
          </Stack>
        </Box>
        <Divider />
      </Box>
      <Box px={6} py={6} flex={1}>
        {showContentView && (
          <ContentView
            subreddit={props.subreddit}
            period={props.period}
            onComplete={() => setViewLoading(false)}
          />
        )}
        {!showContentView && subredditAttributes?.status !== "ready" && (
          <AttributeLoader onReload={getSubredditAttributesCall} />
        )}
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

interface AttributeLoaderProps {
  onReload: () => void;
}

export function AttributeLoader(props: AttributeLoaderProps) {
  useInterval(() => {
    props.onReload();
  }, 3000);
  return <FlexLoadingView />;
}

interface LocalStateSubredditSelectionInputProps {
  subreddit: string;
  viewLoading: boolean;
  setSubreddit: (subreddit: string) => void;
}

function LocalStateSubredditSelectionInput(
  props: LocalStateSubredditSelectionInputProps,
) {
  // This is split out as an optimization. The entire component won't have to re-render on the intermediate state change.
  const settings = useApplicationContext().user.settings;

  const [intermediateSubredditValue, setIntermediateSubredditValue] =
    React.useState(props.subreddit);

  React.useEffect(() => {
    setIntermediateSubredditValue(props.subreddit);
  }, [props.subreddit]);

  return (
    <SubredditSelectionInput
      value={intermediateSubredditValue}
      buttonLabel="View Subreddit"
      isLoading={props.viewLoading}
      onChange={(value) => setIntermediateSubredditValue(value)}
      onSubmit={props.setSubreddit}
      size={{ base: "md", "2xl": "lg" }}
      showNsfw={settings.show_nsfw_in_autocomplete}
    />
  );
}

function getLastSubreddit(): string {
  return localStorage.getItem("inspiration-subreddit") ?? "mildlyinteresting";
}

function setLastSubreddit(subreddit: string) {
  localStorage.setItem("inspiration-subreddit", subreddit);
}

function getLastTimePeriod(): string {
  return localStorage.getItem("inspiration-period") ?? "year";
}

function setLastTimePeriod(period: string) {
  localStorage.setItem("inspiration-period", period);
}
