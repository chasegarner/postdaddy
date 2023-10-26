import React from "react";
import { useApplicationContext } from "../../context/UserInfoContext";
import { UpgradeBanner } from "./UpgradeBanner";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../routes";

type Props = {};

export function ConnectedAccountsUpgradeBanner(props: Props) {
  const appContext = useApplicationContext();
  const navigate = useNavigate();

  if (appContext.subscription.current !== null) {
    return null;
  }

  const accountsConnected = appContext.context.reddit.accounts.length;
  const connectedAccountLimit = appContext.subscription.limits.reddit.accounts;

  if (accountsConnected !== connectedAccountLimit) {
    return null;
  }

  return (
    <UpgradeBanner
      title="Manage more accounts!"
      description="You can only connect one Reddit account on the free plan. Upgrade to a paid plan to connect up to 10 accounts!"
      action={{
        text: "Learn More",
        onClick: () => {
          navigate(Paths.Subscription);
        },
      }}
    />
  );
}
