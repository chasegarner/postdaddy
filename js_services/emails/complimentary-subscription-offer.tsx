import {
  Button,
  Heading,
  Hr,
  Img,
  Section,
  Text,
} from "@react-email/components";
import * as React from "react";
import BaseTemplate from "./base-template";
import { ComplimentarySubscriptionEmail, Recipient } from "../email/model";

interface Props {
  recipient: Recipient;
  domainName: string;
  model: ComplimentarySubscriptionEmail;
}

export function ComplimentarySubscriptionOffer({
  recipient = {
    email: "chase@postdaddy.com",
    name: "Chase Garner",
  },
  domainName = "postdaddy.com",
  model = {
    type: "complimentary-subscription",
  },
}: Props) {
  const subscriptionSettingsLink = `https://app.${domainName}/settings/subscription`;
  return (
    <BaseTemplate previewText="You've received a complimentary subscription to PostDaddy!">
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
        Complimentary subscription offer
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
        You've received a complimentary subscription to PostDaddy! Click the
        button below to review your offer.
      </Text>
      <Section className="mb-[32px] mt-[32px] text-center">
        <Button
          className="rounded-lg bg-[#3182ce] px-5 py-4 text-center text-[14px] font-semibold text-white no-underline"
          href={subscriptionSettingsLink}
        >
          Review Offer
        </Button>
      </Section>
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

export default ComplimentarySubscriptionOffer;
