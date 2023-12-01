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
import { Recipient, SubscriptionDowngradeFailedEmail } from "../email/model";

interface Props {
  recipient: Recipient;
  domainName: string;
  model: SubscriptionDowngradeFailedEmail;
}

export function SubscriptionDowngradeFailed({
  recipient = {
    email: "chase@postdaddy.com",
    name: "Chase Garner",
  },
  domainName = "postdaddy.com",
  model = {
    type: "subscription-downgrade-failed",
  },
}: Props) {
  return (
    <BaseTemplate previewText="Your PostDaddy subscription was canceled to prevent an overpayment">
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
        Your subscription was canceled to prevent an overpayment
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
        Despite our best efforts to downgrade your subscription as you
        requested, we were unable to communicate the change to our payment
        processor. As a precaution, we've canceled your subscription to prevent
        an incorrect charge to your payment method.
      </Text>
      <Text className="text-[14px] leading-[24px] text-black">
        This is not a normal occurence, so as an apology, we'd like to offer you
        a free month of PostDaddy service.
      </Text>
      <Text className="text-[14px] leading-[24px] text-black">
        Support has been notified about your case. Please reach out via the chat
        bubble or to{" "}
        <Link href="mailto:support@postdaddy.com">support@postdaddy.com</Link>,
        and we will make this right!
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

export default SubscriptionDowngradeFailed;
