import { render } from "@react-email/render";
import ConfirmEmailAddress from "../emails/confirm-email-address";
import UpdateEmailAddress from "../emails/update-email-address";
import { NotifyEmailAddressUpdated } from "../emails/notify-email-address-updated";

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
  previous_email: string;
};

function buildConfirmEmailAddressChangeEmail(
  domainName: string,
  recipient: Recipient,
  model: ConfirmEmailAddressChangeEmail,
): EmailContents {
  const htmlContents = render(
    UpdateEmailAddress({ recipient, domainName, model }),
  );
  return {
    subject: "Confirm Email Change - PostDaddy",
    contents: htmlContents,
  };
}

export type NotifyEmailAddressChangedEmail = {
  type: "notify-email-address-changed";
  new_email: string;
};

function buildNotifyEmailAddressChangedEmail(
  domainName: string,
  recipient: Recipient,
  model: NotifyEmailAddressChangedEmail,
): EmailContents {
  const htmlContents = render(
    NotifyEmailAddressUpdated({ recipient, domainName, model }),
  );
  return {
    subject: "Email Address Updated - PostDaddy",
    contents: htmlContents,
  };
}

export type EmailMessageBody =
  | ConfirmEmailAddressEmail
  | ConfirmEmailAddressChangeEmail
  | NotifyEmailAddressChangedEmail;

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
  "notify-email-address-changed": buildNotifyEmailAddressChangedEmail,
};
