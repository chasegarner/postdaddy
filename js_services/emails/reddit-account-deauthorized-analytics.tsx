import {
  Button,
  Heading,
  Hr,
  Img,
  Link,
  Section,
  Text,
} from "@react-email/components";
import * as React from "react";
import BaseTemplate from "./base-template";
import {
  Recipient,
  RedditAccountNonInteractivelyDeauthorizedFromAnalyticsUpdateEmail,
} from "../email/model";

interface Props {
  recipient: Recipient;
  domainName: string;
  model: RedditAccountNonInteractivelyDeauthorizedFromAnalyticsUpdateEmail;
}

export function RedditAccountDeauthorizedFromAnalyticsUpdate({
  recipient = {
    email: "chase@postdaddy.com",
    name: "Chase Garner",
  },
  domainName = "postdaddy.com",
  model = {
    type: "reddit-account-deauthorized-on-analytics-update-attempt",
    reddit_account_name: "FredrickBear",
    subreddit_name: "apple",
    post_title: "iPhone 16 rumors 👀",
  },
}: Props) {
  const accountSettingsLink = `https://app.${domainName}/settings/accounts`;
  const helpLink =
    "https://help.postdaddy.com/troubleshooting/deauthorized-reddit-account";
  return (
    <BaseTemplate previewText="Reauthorize your Reddit account to prevent posting interruptions.">
      <Section className="mt-[32px]">
        <Img
          src={`https://postdaddy.com/pd-512.png`}
          width="64"
          height="64"
          alt="PostDaddy logo"
          className="mx-auto my-0"
        />
      </Section>
      <Heading className="mx-0 my-[30px] p-0 text-center text-[24px] font-normal text-black">
        Reddit account u/{model.reddit_account_name} is deauthorized
      </Heading>
      <Text className="text-[14px] leading-[24px] text-black">
        Hello{" "}
        {recipient.name ?? (
          <a
            className="pointer-events-none cursor-text text-inherit no-underline"
            href="#"
            {...{ name: "upper-email-ref" }}
          >
            {recipient.email}
          </a>
        )}
        ,
      </Text>
      <Text className="text-[14px] leading-[24px] text-black">
        PostDaddy could not update Post Analytics for your post{" "}
        <span className="font-semibold">"{model.post_title}"</span> on{" "}
        <span className="font-semibold">r/{model.subreddit_name}</span> because
        PostDaddy is no longer authorized to use your Reddit account{" "}
        <span className="font-semibold">u/{model.reddit_account_name}</span>.
      </Text>
      <Text className="text-[14px] leading-[24px] text-black">
        If this is unexpected, please reconnect your Reddit account from Account
        Settings to prevent additional posting and analytics interruptions:
      </Text>
      <Section className="mb-[32px] mt-[32px] text-center">
        <Button
          className="rounded-lg bg-[#3182ce] px-5 py-4 text-center text-[14px] font-semibold text-white no-underline"
          href={accountSettingsLink}
        >
          Reauthorize Reddit Account
        </Button>
      </Section>
      <Text className="text-[14px] leading-[24px] text-black">
        If you intentionally deauthorized PostDaddy, no action is required. You
        will not receive more warning emails for this Reddit account.
      </Text>
      <Text className="text-[14px] leading-[24px] text-black">
        For more info on deauthorized Reddit accounts and how to reauthorize
        your account, please read our{" "}
        <Link href={helpLink} className="text-blue-600 no-underline">
          help documentation
        </Link>
        .
      </Text>
      <Text className="text-[14px] leading-[24px] text-black">
        - The PostDaddy Team
      </Text>
      <Hr className="mx-0 my-[26px] w-full border border-solid border-[#eaeaea]" />
      <Text className="text-[12px] leading-[24px] text-[#666666]">
        This is a service email intended for{" "}
        <strong>
          <a
            className="pointer-events-none cursor-text text-inherit no-underline"
            href="#"
            {...{ name: "lower-email-ref" }}
          >
            {recipient.email}
          </a>
        </strong>
        .
      </Text>
    </BaseTemplate>
  );
}

export default RedditAccountDeauthorizedFromAnalyticsUpdate;
