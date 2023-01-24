import {
  Box,
  Button,
  Divider,
  HStack,
  Select,
  Stack,
  Text,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { HiSelector } from "react-icons/hi";
import { useSearchParams } from "react-router-dom";
import { ApiErrorType } from "../../api/base";
import {
  favoriteSubreddit,
  getSubredditMedia,
  GetSubredditMediaFailedResponse,
  GetSubredditMediaPendingResponse,
  GetSubredditMediaResponse,
  GetSubredditMediaSuccessReponse,
  getUserSubredditInfo,
  GetUserSubredditInfoResponse,
  unfavoriteSubreddit,
} from "../../api/subreddits";
import { IndexLoader } from "../../components/IndexLoader";
import { SubredditAutoCompleteInput } from "../../components/SubredditAutoCompleteDropdown";
import { showApiError } from "../../context/NotificationContext";
import { useUserInfo } from "../../context/UserInfoContext";
import { SubredditMediaData } from "../../model/insights";
import { Paginator } from "../../utilities/new-page";
import { setPageTitle } from "../../utils";
import { LoadingView } from "../LoadingView";
import { ContentGallery } from "./ContentGallery";
import { StarButton } from "./StarButton";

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

interface ContentCursor {
  subreddit: string;
  period: string;
  pageNumber: number;
}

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
  const [content, setContent] = React.useState<
    SubredditMediaData[] | undefined
  >();
  const [hasNext, setHasNext] = React.useState(false);
  const [indexing, setIndexing] = React.useState(false);
  const [subredditUnavailableReason, setSubredditUnavailableReason] =
    React.useState<string | undefined>();
  const [loadingMore, setLoadingMore] = React.useState(false);

  const [userSubredditInfo, setUserSubredditInfo] = React.useState<
    GetUserSubredditInfoResponse | undefined
  >();

  const defaultCursor = {
    subreddit: props.subreddit,
    period: props.period,
    pageNumber: 0,
  };

  async function requestMaker(
    cursor: ContentCursor
  ): Promise<
    | [true, GetSubredditMediaSuccessReponse]
    | [
        false,
        (
          | ApiErrorType
          | GetSubredditMediaPendingResponse
          | GetSubredditMediaFailedResponse
        )
      ]
  > {
    const [success, response] = await getSubredditMedia(
      cursor.subreddit,
      cursor.period as any,
      cursor.pageNumber
    );
    if (success) {
      if (response.status === "ready") {
        return [true, response];
      } else {
        return [false, response];
      }
    } else {
      return [false, response];
    }
  }

  function dataLoader(response: GetSubredditMediaSuccessReponse) {
    return response.data;
  }

  function cursorBuilder(
    response: GetSubredditMediaResponse,
    lastCursor: ContentCursor
  ) {
    if (response.status === "ready") {
      return response.next === undefined
        ? false
        : {
            subreddit: lastCursor.subreddit,
            period: lastCursor.period,
            pageNumber: lastCursor.pageNumber + 1,
          };
    }
    return false;
  }

  function onError(
    error:
      | ApiErrorType
      | GetSubredditMediaPendingResponse
      | GetSubredditMediaFailedResponse
  ) {
    if (typeof error === "object" && "status" in error) {
      if (error.status === "pending") {
        setIndexing(true);
      } else if (error.status === "failed") {
        setSubredditUnavailableReason(error.reason as string);
      }
      return false;
    } else {
      showApiError(toast, "Failed to load inspiration content", error);
      return true;
    }
  }

  function onSuccess(
    data: SubredditMediaData[],
    lastCursor: ContentCursor,
    hasNext: boolean
  ) {
    setIndexing(false);
    setSubredditUnavailableReason(undefined);
    setContent(data);
    setHasNext(hasNext);
    setLastSubreddit(lastCursor.subreddit);
    setLastTimePeriod(lastCursor.period);
  }

  const [contentPaginator] = React.useState(
    new Paginator(
      {
        requestMaker,
        dataLoader,
        cursorBuilder,
        onError,
        onSuccess,
      },
      defaultCursor
    )
  );

  const userInfo = useUserInfo();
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

  React.useEffect(() => {
    setIndexing(false);
    setSubredditUnavailableReason(undefined);
    setHasNext(false);
    setContent(undefined);
    contentPaginator.reset(defaultCursor);
    contentPaginator.loadData();
    // TODO: Restore when working on SR manager
    // getUserSubredditInfoCall();
  }, [props.period, props.subreddit]);

  React.useEffect(() => {
    setPageTitle(
      userSubredditInfo ? `Inspiration: r/${props.subreddit}` : "Inspiration"
    );
  }, [userSubredditInfo]);

  return (
    <Stack>
      <Box
        backgroundColor={"bg-canvas"}
        zIndex={1000}
        top={0}
        position={"sticky"}
        boxShadow={shadow}
      >
        <Box px={6} py={6}>
          <HStack justify={"space-between"}>
            <HStack flex={1} spacing={"4"}>
              {/* <CategorySwitcherButton /> */}
              <SubredditAutoCompleteInput
                initialValue={props.subreddit}
                isLoading={indexing}
                onSubmit={props.setSubreddit}
                onChange={() => {}}
                submitOnBlur={false}
                size="lg"
                showNsfw={
                  userInfo.state.userInfo.settings?.show_nsfw_in_autocomplete ??
                  true
                }
              />
              <TimePeriodSelect
                initialValue={props.period}
                onSelect={props.setPeriod}
              />
            </HStack>
            <HStack>
              {userSubredditInfo !== undefined && (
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
              )}
            </HStack>
          </HStack>
        </Box>
        <Divider />
      </Box>

      <Box px={6} py={6}>
        {content === undefined && !indexing && <LoadingView />}
        {indexing && (
          <IndexLoader
            reload={async () => {
              contentPaginator.reset(defaultCursor);
              await contentPaginator.loadData();
            }}
            subredditName={props.subreddit}
            firstTime={true}
          />
        )}
        {!indexing && !subredditUnavailableReason && content !== undefined && (
          <>
            {content.length > 0 && (
              <>
                <ContentGallery data={content} />
                {hasNext && (
                  <Button
                    mt="6"
                    width={"100%"}
                    colorScheme={"blue"}
                    size="lg"
                    isLoading={loadingMore}
                    loadingText="Loading more..."
                    onClick={async () => {
                      setLoadingMore(true);
                      await contentPaginator.loadData();
                      setLoadingMore(false);
                    }}
                  >
                    Load More
                  </Button>
                )}
              </>
            )}
            {content.length === 0 && (
              <NoContentView subreddit={props.subreddit} />
            )}
          </>
        )}
        {subredditUnavailableReason && <>{subredditUnavailableReason}</>}
      </Box>
    </Stack>
  );
}

interface NoContentViewProps {
  subreddit: string;
}

function NoContentView(props: NoContentViewProps) {
  return (
    <Stack align={"center"} justify="center" height={"25vh"}>
      <Text fontWeight={"semibold"} fontSize={"3xl"}>
        No Content
      </Text>
      <Text maxW="lg" align={"center"}>
        <Box display={"inline"} fontWeight={"medium"}>
          r/{props.subreddit}
        </Box>{" "}
        has no content in the selected timeframe, or it may be a text-only
        subreddit.
      </Text>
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
}

function TimePeriodSelect(props: TimePeriodSelectProps) {
  return (
    <Select
      maxWidth={"48"}
      onChange={(e) => props.onSelect(e.target.value)}
      size={"lg"}
      value={props.initialValue}
      bgColor="bg-surface"
    >
      <option value="month">Month</option>
      <option value="year">Year</option>
      <option value="all">All Time</option>
    </Select>
  );
}
