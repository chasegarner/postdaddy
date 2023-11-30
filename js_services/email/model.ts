import { render } from "@react-email/render";
import ConfirmEmailAddress from "../emails/confirm-email-address";
import UpdateEmailAddress from "../emails/update-email-address";
import { NotifyEmailAddressUpdated } from "../emails/notify-email-address-updated";
import { ResetPassword } from "../emails/reset-password";
import ComplimentarySubscriptionOffer from "../emails/complimentary-subscription-offer";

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
    subject: "Verify Email Address",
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
    subject: "Confirm Email Change",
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
    subject: "Email Address Updated",
    contents: htmlContents,
  };
}

export type ResetPasswordEmail = {
  type: "reset-password";
  confirmation_id: string;
};

function buildPasswordResetEmail(
  domainName: string,
  recipient: Recipient,
  model: ResetPasswordEmail,
): EmailContents {
  const htmlContents = render(ResetPassword({ recipient, domainName, model }));
  return {
    subject: "Reset Password",
    contents: htmlContents,
  };
}

export type ComplimentarySubscriptionEmail = {
  type: "complimentary-subscription";
};

function buildComplimentarySubscriptionEmail(
  domainName: string,
  recipient: Recipient,
  model: ComplimentarySubscriptionEmail,
): EmailContents {
  const htmlContents = render(
    ComplimentarySubscriptionOffer({ recipient, domainName, model }),
  );
  return {
    subject: "Complimentary Subscription",
    contents: htmlContents,
  };
}

export type EmailMessageBody =
  | ConfirmEmailAddressEmail
  | ConfirmEmailAddressChangeEmail
  | NotifyEmailAddressChangedEmail
  | ResetPasswordEmail
  | ComplimentarySubscriptionEmail;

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
  "reset-password": buildPasswordResetEmail,
  "complimentary-subscription": buildComplimentarySubscriptionEmail,
};
