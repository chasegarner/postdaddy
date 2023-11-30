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
import { ResetPasswordEmail, Recipient } from "../email/model";

interface Props {
  recipient: Recipient;
  domainName: string;
  model: ResetPasswordEmail;
}

export function ResetPassword({
  recipient = {
    email: "chase@postdaddy.com",
    name: "Chase Garner",
  },
  domainName = "postdaddy.com",
  model = {
    type: "reset-password",
    confirmation_id: "12345",
  },
}: Props) {
  const confirmationLink = `https://${domainName}/confirm-password-reset/?code=${model.confirmation_id}`;
  return (
    <BaseTemplate previewText="Reset your PostDaddy password.">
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
        Reset your password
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
        Click on the button below to set a new password for PostDaddy.
      </Text>
      <Section className="mb-[32px] mt-[32px] text-center">
        <Button
          className="rounded-lg bg-[#3182ce] px-5 py-4 text-center text-[14px] font-semibold text-white no-underline"
          href={confirmationLink}
        >
          Reset Password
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
        . If you did not request a password reset, you can safely ignore this
        email.
      </Text>
    </BaseTemplate>
  );
}

export default ResetPassword;
