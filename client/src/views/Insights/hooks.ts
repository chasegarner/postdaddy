import React from "react";
import {
  getSubredditData,
  GetSubredditInsightsResponse,
  GetSubredditInsightsSuccessResponse,
  getSubredditMedia,
  GetSubredditMediaResponse,
  GetSubredditMediaSuccessResponse,
} from "../../api/subreddits";

interface SubredditInsightsDataReady {
  status: "ready";
  statistics: GetSubredditInsightsSuccessResponse;
  content: GetSubredditMediaSuccessResponse;
}

interface SubredditInsightsDataPending {
  status: "pending";
  firstTime: boolean;
  reload: () => void;
}

interface SubredditInsightsDataFailed {
  status: "failed";
  reason: string;
}

type SubredditInsightsData =
  | SubredditInsightsDataReady
  | SubredditInsightsDataPending
  | SubredditInsightsDataFailed;

export function useSubredditInsightsData(
  subredditName: string
): SubredditInsightsData {
  React.useEffect(() => {
    setInsightsResponse(undefined);
    setContentResponse(undefined);
    loadSubredditData();
  }, [subredditName]);

  const [insightsResponse, setInsightsResponse] = React.useState<
    GetSubredditInsightsResponse | undefined
  >();
  const [contentResponse, setContentResponse] = React.useState<
    GetSubredditMediaResponse | undefined
  >();

  async function loadSubredditData() {
    const subredditData = getSubredditData(subredditName);
    const subredditMedia = getSubredditMedia(subredditName, "year", 0, 20);

    const [subredditDataResults, subredditMediaResults] = await Promise.all([
      subredditData,
      subredditMedia,
    ]);

    const [success, response] = subredditDataResults;
    if (success) {
      setInsightsResponse(response);
    }

    const [mediaSuccess, mediaResponse] = subredditMediaResults;
    if (mediaSuccess) {
      setContentResponse(mediaResponse);
    }
  }

  if (
    insightsResponse?.status === "ready" &&
    contentResponse?.status === "ready"
  ) {
    return {
      status: "ready",
      statistics: insightsResponse,
      content: contentResponse,
    };
  }

  if (
    insightsResponse?.status === "failed" ||
    contentResponse?.status === "failed"
  ) {
    return {
      status: "failed",
      reason:
        insightsResponse?.status === "failed"
          ? insightsResponse.reason
          : "error",
    };
  }

  return {
    status: "pending",
    firstTime:
      insightsResponse?.status === "pending" ||
      contentResponse?.status === "pending",
    reload: () => loadSubredditData(),
  };
}
