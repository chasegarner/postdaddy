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
import { ConfirmEmailAddressChangeEmail, Recipient } from "../email/model";

interface Props {
  recipient: Recipient;
  domainName: string;
  model: ConfirmEmailAddressChangeEmail;
}

export function UpdateEmailAddress({
  recipient = {
    email: "chase@postdaddy.com",
    name: "Chase Garner",
  },
  domainName = "postdaddy.com",
  model = {
    type: "confirm-email-address-change",
    confirmation_id: "12345",
    previous_email: "chase@garner.red",
  },
}: Props) {
  const confirmationLink = `https://app.${domainName}/email/confirm?code=${model.confirmation_id}`;
  return (
    <BaseTemplate previewText="Confirm your email address change on PostDaddy.">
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
        Confirm your email change on <strong>PostDaddy</strong>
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
        Confirm your email change from{" "}
        <a
          className="pointer-events-none cursor-text font-semibold text-inherit no-underline"
          href="#"
          {...{ name: "old-mail-ref" }}
        >
          {model.previous_email}
        </a>{" "}
        to{" "}
        <a
          className="pointer-events-none cursor-text font-semibold text-inherit no-underline"
          href="#"
          {...{ name: "new-mail-ref" }}
        >
          {recipient.email}
        </a>{" "}
        by clicking the button below.
      </Text>
      <Section className="mb-[32px] mt-[32px] text-center">
        <Button
          className="rounded-lg bg-[#3182ce] px-5 py-4 text-center text-[14px] font-semibold text-white no-underline"
          href={confirmationLink}
        >
          Update Email Address
        </Button>
      </Section>
      <Text className="text-[14px] leading-[24px] text-black">
        or copy and paste this URL into your browser:{" "}
        <Link href={confirmationLink} className="text-blue-600 no-underline">
          {confirmationLink}
        </Link>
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
        . If you did not intend to make this change, you can ignore this email.
      </Text>
    </BaseTemplate>
  );
}

export default UpdateEmailAddress;
