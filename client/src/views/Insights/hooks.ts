import React from "react";
import {
  getSubredditAttributes,
  GetSubredditAttributesResponse,
  GetSubredditAttributesSuccessResponse,
  getSubredditData,
  GetSubredditInsightsResponse,
  GetSubredditInsightsSuccessResponse,
  getSubredditMedia,
  GetSubredditMediaResponse,
  GetSubredditMediaSuccessResponse,
} from "../../api/subreddits";
import { SubredditAccessError } from "../../model/validation";

interface SubredditInsightsDataReady {
  status: "ready";
  statistics: GetSubredditInsightsSuccessResponse;
  content: GetSubredditMediaSuccessResponse;
  attributes: GetSubredditAttributesSuccessResponse;
}

interface SubredditInsightsDataPending {
  status: "pending";
  firstTime: boolean;
  reload: () => void;
}

interface SubredditInsightsDataFailed {
  status: "failed";
  reason: SubredditAccessError | "application";
}

interface SubredditInsightsDataUnavailable {
  status: "unavailable";
}

interface SubredditInsightsDataTimedOut {
  status: "timed-out";
}

type SubredditInsightsData =
  | SubredditInsightsDataReady
  | SubredditInsightsDataPending
  | SubredditInsightsDataFailed
  | SubredditInsightsDataUnavailable
  | SubredditInsightsDataTimedOut;

export function useSubredditInsightsData(
  subredditName: string,
): SubredditInsightsData {
  React.useEffect(() => {
    setInsightsResponse(undefined);
    setContentResponse(undefined);
    setAttributesResponse(undefined);
    loadSubredditData();
    setLoadAttempts(0);
    setApplicationError(false);
  }, [subredditName]);

  const [insightsResponse, setInsightsResponse] = React.useState<
    GetSubredditInsightsResponse | undefined
  >();
  const [contentResponse, setContentResponse] = React.useState<
    GetSubredditMediaResponse | undefined
  >();
  const [attributesResponse, setAttributesResponse] = React.useState<
    GetSubredditAttributesResponse | undefined
  >();
  const [loadAttempts, setLoadAttempts] = React.useState(0);
  const [applicationError, setApplicationError] = React.useState(false);

  const timedOut = loadAttempts > 20;

  async function loadSubredditData() {
    const subredditData = getSubredditData(subredditName);
    const subredditMedia = getSubredditMedia(
      subredditName,
      "year",
      false,
      0,
      20,
    );
    const subredditAttributes = getSubredditAttributes(subredditName);

    const [
      subredditDataResults,
      subredditMediaResults,
      subredditAttributesResults,
    ] = await Promise.all([subredditData, subredditMedia, subredditAttributes]);

    const [success, response] = subredditDataResults;
    if (success) {
      setInsightsResponse(response);
    } else {
      setApplicationError(true);
    }

    const [mediaSuccess, mediaResponse] = subredditMediaResults;
    if (mediaSuccess) {
      setContentResponse(mediaResponse);
    } else {
      setApplicationError(true);
    }

    const [attributesSuccess, attributesResponse] = subredditAttributesResults;

    if (attributesSuccess) {
      setAttributesResponse(attributesResponse);
    } else {
      setApplicationError(true);
    }
  }

  if (applicationError) {
    return {
      status: "failed",
      reason: "application",
    };
  }

  if (
    insightsResponse?.status === "ready" &&
    contentResponse?.status === "ready" &&
    attributesResponse?.status === "ready"
  ) {
    return {
      status: "ready",
      statistics: insightsResponse,
      content: contentResponse,
      attributes: attributesResponse,
    };
  }

  if (
    insightsResponse?.status === "failed" ||
    contentResponse?.status === "failed" ||
    attributesResponse?.status === "failed"
  ) {
    let reason: SubredditAccessError;
    if (insightsResponse?.status === "failed") {
      reason = insightsResponse.reason;
    } else if (contentResponse?.status === "failed") {
      reason = contentResponse.reason;
    } else if (attributesResponse?.status === "failed") {
      reason = attributesResponse.reason;
    } else {
      reason = "other" as SubredditAccessError;
    }
    return {
      status: "failed",
      reason,
    };
  }

  if (
    insightsResponse?.status === "unavailable" ||
    contentResponse?.status === "unavailable" ||
    attributesResponse?.status === "unavailable"
  ) {
    return {
      status: "unavailable",
    };
  }

  if (timedOut) {
    return {
      status: "timed-out",
    };
  }

  return {
    status: "pending",
    firstTime:
      insightsResponse?.status === "pending" ||
      contentResponse?.status === "pending",
    reload: () => {
      loadSubredditData();
      setLoadAttempts(loadAttempts + 1);
    },
  };
}
