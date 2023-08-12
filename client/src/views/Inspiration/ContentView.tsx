import { Button, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { ApiErrorType } from "../../api/base";
import {
  getSubredditMedia,
  GetSubredditMediaFailedResponse,
  GetSubredditMediaPendingResponse,
  GetSubredditMediaResponse,
  GetSubredditMediaSuccessResponse,
  GetSubredditMediaUnavailableResponse,
} from "../../api/subreddits";
import { IndexLoader } from "../../components/IndexLoader";
import { showApiError } from "../../context/NotificationContext";
import { SubredditMediaData } from "../../model/insights";
import { SubredditAccessError } from "../../model/validation";
import { Paginator } from "../../utilities/new-page";
import { BannedView } from "../Access/BannedView";
import { NoExistView } from "../Access/NoExistView";
import { OtherErrorView } from "../Access/OtherErrorView";
import { PrivateView } from "../Access/PrivateView";
import { QuarantinedView } from "../Access/QuarantinedView";
import { FlexLoadingView } from "../LoadingView";
import { ContentGallery } from "./ContentGallery";
import { NoContentView } from "./NoContentView";
import { TimedOutView } from "../Access/TimedOutView";
import { ApiErrorView } from "../Access/ApiErrorView";

interface Props {
  subreddit: string;
  period: string;
  onComplete: () => void;
}

interface ContentCursor {
  subreddit: string;
  period: string;
  pageNumber: number;
}

export function ContentView(props: Props) {
  const toast = useToast();

  const [content, setContent] = React.useState<
    SubredditMediaData[] | undefined
  >();
  const [hasNext, setHasNext] = React.useState(false);
  const [indexing, setIndexing] = React.useState(false);
  const [subredditUnavailableReason, setSubredditUnavailableReason] =
    React.useState<
      SubredditAccessError | "application" | "unavailable" | undefined
    >();
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [loadAttempts, setLoadAttempts] = React.useState(0);

  const timedOut = loadAttempts > 20;

  const defaultCursor = {
    subreddit: props.subreddit,
    period: props.period,
    pageNumber: 0,
  };

  async function requestMaker(
    cursor: ContentCursor,
  ): Promise<
    | [true, GetSubredditMediaSuccessResponse]
    | [
        false,
        (
          | ApiErrorType
          | GetSubredditMediaPendingResponse
          | GetSubredditMediaFailedResponse
          | GetSubredditMediaUnavailableResponse
        ),
      ]
  > {
    const [success, response] = await getSubredditMedia(
      cursor.subreddit,
      cursor.period as any,
      cursor.pageNumber,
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

  function dataLoader(response: GetSubredditMediaSuccessResponse) {
    return response.data;
  }

  function cursorBuilder(
    response: GetSubredditMediaResponse,
    lastCursor: ContentCursor,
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
      | GetSubredditMediaUnavailableResponse,
  ) {
    if (typeof error === "object" && "status" in error) {
      if (error.status === "pending") {
        setIndexing(true);
      } else if (error.status === "failed") {
        setIndexing(false);
        setSubredditUnavailableReason(error.reason as SubredditAccessError);
        props.onComplete();
      } else if (error.status === "error") {
        setIndexing(false);
        setSubredditUnavailableReason("application");
        props.onComplete();
      } else if (error.status === "unavailable") {
        setIndexing(false);
        setSubredditUnavailableReason("unavailable");
        props.onComplete();
      }
      return false;
    } else {
      showApiError(toast, "Failed to load inspiration content", error);
      props.onComplete();
      return true;
    }
  }

  function onSuccess(
    data: SubredditMediaData[],
    lastCursor: ContentCursor,
    hasNext: boolean,
  ) {
    setIndexing(false);
    props.onComplete();
    setSubredditUnavailableReason(undefined);
    setContent(data);
    setHasNext(hasNext);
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
      defaultCursor,
    ),
  );

  React.useEffect(() => {
    setIndexing(false);
    props.onComplete();
    setSubredditUnavailableReason(undefined);
    setHasNext(false);
    setContent(undefined);
    contentPaginator.reset(defaultCursor);
    contentPaginator.loadData();
    setLoadAttempts(0);
  }, [props.period, props.subreddit]);

  return (
    <>
      {content === undefined && !indexing && !subredditUnavailableReason && (
        <FlexLoadingView />
      )}
      {!timedOut && !subredditUnavailableReason && indexing && (
        <IndexLoader
          reload={async () => {
            contentPaginator.reset(defaultCursor);
            await contentPaginator.loadData();
            setLoadAttempts(loadAttempts + 1);
          }}
          subredditName={props.subreddit}
          firstTime={true}
        />
      )}
      {!timedOut &&
        !indexing &&
        !subredditUnavailableReason &&
        content !== undefined && (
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
                    Load more
                  </Button>
                )}
              </>
            )}
            {content.length === 0 && (
              <NoContentView subreddit={props.subreddit} />
            )}
          </>
        )}
      {timedOut && content === undefined && (
        <TimedOutView subredditName={props.subreddit} />
      )}
      {!indexing && subredditUnavailableReason === "application" && (
        <ApiErrorView subredditName={props.subreddit} />
      )}
      {!indexing && subredditUnavailableReason === "banned" && (
        <BannedView subredditName={props.subreddit} />
      )}
      {!indexing && subredditUnavailableReason === "no_exist" && (
        <NoExistView subredditName={props.subreddit} />
      )}
      {!indexing && subredditUnavailableReason === "other" && (
        <OtherErrorView subredditName={props.subreddit} />
      )}
      {!indexing && subredditUnavailableReason === "private" && (
        <PrivateView subredditName={props.subreddit} />
      )}
      {!indexing && subredditUnavailableReason === "quarantined" && (
        <QuarantinedView subredditName={props.subreddit} />
      )}
      {!indexing && subredditUnavailableReason === "reddit_error" && (
        <Text>Reddit is down</Text>
      )}
      {!indexing && subredditUnavailableReason === "unavailable" && (
        <Text>Indexing is disabled</Text>
      )}
    </>
  );
}
