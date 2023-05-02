import { Stack } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import {
  hasBestSubscription,
  useApplicationContext,
  useDatePreferences,
} from "../context/UserInfoContext";
import { Paths } from "../routes";
import { formatBillingDate } from "../utilities/date";
import { Banner } from "./Banner";

interface Props {
  newPost: boolean;
}

export function PostingWarnings(props: Props) {
  const appContext = useApplicationContext();
  const { timezone, use24HourTime } = useDatePreferences();
  const navigate = useNavigate();

  const postLimitExceeded =
    props.newPost &&
    appContext.context.reddit.post_stats.scheduled >=
      (appContext.subscription.limits.reddit.posts ?? Number.MAX_SAFE_INTEGER);

  const subscriptionCapped = hasBestSubscription(appContext);
  const emailUnverified =
    appContext.user.email_verified === false &&
    appContext.subscription.current === null;

  return (
    <Stack spacing={"6"} mb="6">
      {appContext.context.reddit.accounts.length === 0 && (
        <Banner
          title="No Reddit accounts connected"
          status="warning"
          description="You must connect a Reddit account to schedule posts."
          allowClose={false}
          buttonTitle={"Connect account"}
          buttonOnClick={() => navigate(Paths.ConnectedAccounts)}
          rounded={true}
        />
      )}
      {postLimitExceeded && emailUnverified && (
        <Banner
          title="Scheduled post limit reached"
          status="warning"
          description="Verify your email address, or upgrade to a paid subscription to increase your post limit!"
          allowClose={false}
          buttonTitle={"Upgrade subscription"}
          buttonOnClick={() => navigate(Paths.Subscription)}
          rounded={true}
        />
      )}
      {postLimitExceeded && !emailUnverified && !subscriptionCapped && (
        <Banner
          title="Scheduled post limit reached"
          status="warning"
          description="Upgrade your subscription for more posts per month!"
          allowClose={false}
          buttonTitle={"Upgrade subscription"}
          buttonOnClick={() => navigate(Paths.Subscription)}
          rounded={true}
        />
      )}
      {postLimitExceeded &&
        !emailUnverified &&
        subscriptionCapped &&
        appContext.subscription.current && (
          // TODO (Launch): This is wrong since quota resets are locked to the month rather than the billing period
          <Banner
            title="Scheduled post limit reached"
            status="warning"
            description={`Your post quota will reset on ${formatBillingDate(
              appContext.subscription.current.billing_date,
              timezone,
              use24HourTime
            )}.`}
            allowClose={false}
            rounded={true}
          />
        )}
    </Stack>
  );
}
