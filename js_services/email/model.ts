type BaseEmailModel = {
  recipient: {
    email: string;
    name?: string;
  };
};

type EmailContents = {
  subject: string;
  contents: string;
};

export type ConfirmEmailAddressEmail = BaseEmailModel & {
  type: "confirm-email-address";
  confirmation_id: string;
};

function buildConfirmEmailAddressEmail(
  domainName: string,
  model: ConfirmEmailAddressEmail,
): EmailContents {
  return {
    subject: "Verify Email Address - PostDaddy",
    contents: `Click this link to verify your email address: https://app.${domainName}/email/confirm?code=${model.confirmation_id}`,
  };
}

export type EmailMessage = ConfirmEmailAddressEmail;

export const emailBuilders: Record<
  EmailMessage["type"],
  (domainName: string, model: any) => EmailContents
> = {
  "confirm-email-address": buildConfirmEmailAddressEmail,
};
