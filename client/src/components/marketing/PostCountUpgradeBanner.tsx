import React from "react";
import {
  useApplicationContext,
  useDatePreferences,
} from "../../context/UserInfoContext";
import { UpgradeBanner } from "./UpgradeBanner";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { makeShortFormatDate } from "../../utilities/date";

type Props = {};

export function PostCountUpgradeBanner(props: Props) {
  const appContext = useApplicationContext();
  const { timezone, use24HourTime } = useDatePreferences();
  const navigate = useNavigate();

  const postCountInPeriod = appContext.context.reddit.post_stats.scheduled;
  const postLimit = appContext.subscription.limits.reddit.posts;
  const remainingPosts =
    postLimit === null ? undefined : postLimit - postCountInPeriod;

  const periodEnd = appContext.subscription.usage_period.end;

  if (remainingPosts === undefined) {
    return null;
  }

  const postsString = buildRemainingPostCountString(
    remainingPosts,
    periodEnd,
    timezone,
    use24HourTime,
  );

  if (appContext.subscription.current === null) {
    return (
      <UpgradeBanner
        title="Schedule more posts!"
        description={`${postsString} Upgrade to a paid plan for more posts, more connected Reddit accounts, and unique links for all content posts!`}
        flexProps={{ mb: 8 }}
        action={{
          text: "Learn More",
          onClick: () => {
            navigate(Paths.Subscription);
          },
        }}
        closable={{
          key: "my-schedule-lead",
          intervalInDays: 2,
        }}
      />
    );
  }

  return null;
}

function buildRemainingPostCountString(
  remainingPosts: number,
  periodEnd: string,
  timezone: string | undefined,
  use24HourTime: boolean,
) {
  const shortDate = makeShortFormatDate(periodEnd, timezone, use24HourTime);
  if (remainingPosts <= 0) {
    return `You have no posts remaining in the current period (resets on ${shortDate}).`;
  }
  return `You have ${remainingPosts.toLocaleString()} post${
    remainingPosts === 1 ? "" : "s"
  } remaining in the current period (resets on ${shortDate}).`;
}
