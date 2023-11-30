import { render } from "@react-email/render";
import ConfirmEmailAddress from "../emails/confirm-email-address";

type EmailContents = {
  subject: string;
  contents: string;
};

export type ConfirmEmailAddressEmail = {
  type: "confirm-email-address";
  confirmation_id: string;
};

function buildConfirmEmailAddressEmail(
  domainName: string,
  recipient: Recipient,
  model: ConfirmEmailAddressEmail,
): EmailContents {
  const htmlContents = render(
    ConfirmEmailAddress({ recipient, domainName, model }),
  );
  return {
    subject: "Verify Email Address - PostDaddy",
    contents: htmlContents,
  };
}

export type ConfirmEmailAddressChangeEmail = {
  type: "confirm-email-address-change";
  confirmation_id: string;
};

function buildConfirmEmailAddressChangeEmail(
  domainName: string,
  recipient: Recipient,
  model: ConfirmEmailAddressChangeEmail,
): EmailContents {
  return {
    subject: "Confirm Email Change - PostDaddy",
    contents: `Hello ${recipient.email},\n\nClick this link to confirm your recent email address change: https://app.${domainName}/email/confirm?code=${model.confirmation_id}\n\n-The PostDaddy Team`,
  };
}

export type EmailMessageBody =
  | ConfirmEmailAddressEmail
  | ConfirmEmailAddressChangeEmail;

export type Recipient = {
  email: string;
  name?: string;
};

export type EmailPayload = {
  recipient: Recipient;
  configuration_set_name: string;
  body: EmailMessageBody;
};

export const emailBuilders: Record<
  EmailMessageBody["type"],
  (domainName: string, recipient: Recipient, model: any) => EmailContents
> = {
  "confirm-email-address": buildConfirmEmailAddressEmail,
  "confirm-email-address-change": buildConfirmEmailAddressChangeEmail,
};
