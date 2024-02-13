import { Stack, StackProps } from "@chakra-ui/react";
import * as React from "react";
import { useApplicationContext } from "../../../context/UserInfoContext";
import { HeadingGroup } from "../HeadingGroup";
import { isTeamSelected } from "../../../team";
import { ConnectedAccountsUpgradeBanner } from "../../../components/marketing/ConnectedAccountsUpgradeBanner";
import { RedgifsAccountsTable } from "./redgifs/RedgifsAccountsTable";
import { RedditAccountsTable } from "./reddit/RedditAccountsTable";
import { TikTokAccountsTable } from "./tiktok/TikTokAccountsTable";

export function ConnectedAccountSettings(props: StackProps) {
  const appContext = useApplicationContext();
  const teamSelected = isTeamSelected();
  return (
    <Stack spacing="10">
      <ConnectedAccountsUpgradeBanner />
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          description={
            teamSelected
              ? undefined
              : "Connect accounts to schedule content. Go to Reddit.com and sign into the account that you want to link, then return to this page to link the account."
          }
          size="xs"
          title="Reddit Accounts"
        />
        <RedditAccountsTable
          accounts={appContext.context.reddit.accounts}
          readOnly={teamSelected}
        />
      </Stack>
      <Stack as="section" spacing="6" {...props}>
        <HeadingGroup
          description={
            teamSelected
              ? undefined
              : "Connect RedGIFs accounts to automate adult content posts to Reddit."
          }
          size="xs"
          title="RedGIFs Accounts"
        />
        <RedgifsAccountsTable
          accounts={appContext.context.redgifs?.accounts ?? []}
          readOnly={teamSelected}
        />
      </Stack>
      {appContext.experiments?.includes("tiktok") && (
        <Stack as="section" spacing="6" {...props}>
          <HeadingGroup
            description={
              teamSelected
                ? undefined
                : "Schedule videos and photos to TikTok. Go to TikTok.com and sign into the account you want to link, then return to this page to link the account."
            }
            size="xs"
            title="TikTok Accounts"
          />
          <TikTokAccountsTable
            accounts={appContext.context.tiktok?.accounts ?? []}
            readOnly={teamSelected}
          />
        </Stack>
      )}
    </Stack>
  );
}
