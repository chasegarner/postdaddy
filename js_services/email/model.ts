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
  return {
    subject: "Verify Email Address - PostDaddy",
    contents: `Click this link to verify your email address: https://app.${domainName}/email/confirm?code=${model.confirmation_id}`,
  };
}

export type EmailMessageBody = ConfirmEmailAddressEmail;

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
};
