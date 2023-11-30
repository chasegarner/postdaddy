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
import { NotifyEmailAddressChangedEmail, Recipient } from "../email/model";

interface Props {
  recipient: Recipient;
  domainName: string;
  model: NotifyEmailAddressChangedEmail;
}

export function NotifyEmailAddressUpdated({
  recipient = {
    email: "chase@garner.red",
    name: "Chase Garner",
  },
  domainName = "postdaddy.com",
  model = {
    type: "notify-email-address-changed",
    new_email: "chase@postdaddy.com",
  },
}: Props) {
  return (
    <BaseTemplate previewText="Your email address was updated in PostDaddy.">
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
        Email address changed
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
        Your PostDaddy email address was changed to{" "}
        <a
          className="pointer-events-none cursor-text font-semibold text-inherit no-underline"
          href="#"
          {...{ name: "new-mail-ref" }}
        >
          {model.new_email}
        </a>
        .
      </Text>
      <Text className="text-[14px] leading-[24px] text-black">
        If you did not make this change, please contact us at{" "}
        <Link href="mailto:support@postdaddy.com">support@postdaddy.com</Link>.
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

export default NotifyEmailAddressUpdated;
