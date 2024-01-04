import { render } from "@react-email/render";
import ConfirmEmailAddress from "../emails/confirm-email-address";
import UpdateEmailAddress from "../emails/update-email-address";
import { NotifyEmailAddressUpdated } from "../emails/notify-email-address-updated";
import { ResetPassword } from "../emails/reset-password";
import ComplimentarySubscriptionOffer from "../emails/complimentary-subscription-offer";
import SubscriptionDowngradeFailed from "../emails/subscription-downgrade-failed";
import { SubscriptionDowngradeFallbackFailed } from "../emails/subscription-downgrade-fallback-failed";
import { RedditAccountDeauthorizedFromPost } from "../emails/reddit-account-deauthorized-post";
import RedditAccountDeauthorizedFromDeletion from "../emails/reddit-account-deauthorized-deletion";
import RedditAccountDeauthorizedFromAnalyticsUpdate from "../emails/reddit-account-deauthorized-analytics";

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

export type SubscriptionDowngradeFailedEmail = {
  type: "subscription-downgrade-failed";
};

function buildSubscriptionDowngradeFailedEmail(
  domainName: string,
  recipient: Recipient,
  model: SubscriptionDowngradeFailedEmail,
): EmailContents {
  const htmlContents = render(
    SubscriptionDowngradeFailed({ recipient, domainName, model }),
  );
  return {
    subject: "[ACTION REQUIRED] Subscription Canceled",
    contents: htmlContents,
  };
}

export type SubscriptionDowngradeFallbackFailedEmail = {
  type: "subscription-downgrade-fallback-failed";
};

function buildSubscriptionDowngradeFallbackFailedEmail(
  domainName: string,
  recipient: Recipient,
  model: SubscriptionDowngradeFallbackFailedEmail,
): EmailContents {
  const htmlContents = render(
    SubscriptionDowngradeFallbackFailed({ recipient, domainName, model }),
  );
  return {
    subject: "[ACTION REQUIRED] Subscription Downgrade Failed",
    contents: htmlContents,
  };
}

export type RedditAccountNonInteractivelyDeauthorizedFromPostEmail = {
  type: "reddit-account-deauthorized-on-post-attempt";
  reddit_account_name: string;
  post_title: string;
  subreddit_name: string;
};

function buildRedditAccountDeauthorizedFromPostEmail(
  domainName: string,
  recipient: Recipient,
  model: RedditAccountNonInteractivelyDeauthorizedFromPostEmail,
): EmailContents {
  const htmlContents = render(
    RedditAccountDeauthorizedFromPost({ recipient, domainName, model }),
  );
  return {
    subject: `[ACTION REQUIRED] Reddit account u/${model.reddit_account_name} is deauthorized`,
    contents: htmlContents,
  };
}

export type RedditAccountNonInteractivelyDeauthorizedFromDeletionEmail = {
  type: "reddit-account-deauthorized-on-deletion-attempt";
  reddit_account_name: string;
  post_title: string;
  subreddit_name: string;
};

function buildRedditAccountDeauthorizedFromDeletionEmail(
  domainName: string,
  recipient: Recipient,
  model: RedditAccountNonInteractivelyDeauthorizedFromDeletionEmail,
): EmailContents {
  const htmlContents = render(
    RedditAccountDeauthorizedFromDeletion({ recipient, domainName, model }),
  );
  return {
    subject: `[ACTION REQUIRED] Reddit account u/${model.reddit_account_name} is deauthorized`,
    contents: htmlContents,
  };
}

export type RedditAccountNonInteractivelyDeauthorizedFromAnalyticsUpdateEmail =
  {
    type: "reddit-account-deauthorized-on-analytics-update-attempt";
    reddit_account_name: string;
    post_title: string;
    subreddit_name: string;
  };

function buildRedditAccountDeauthorizedFromAnalyticsUpdateEmail(
  domainName: string,
  recipient: Recipient,
  model: RedditAccountNonInteractivelyDeauthorizedFromAnalyticsUpdateEmail,
): EmailContents {
  const htmlContents = render(
    RedditAccountDeauthorizedFromAnalyticsUpdate({
      recipient,
      domainName,
      model,
    }),
  );
  return {
    subject: `[ACTION REQUIRED] Reddit account u/${model.reddit_account_name} is deauthorized`,
    contents: htmlContents,
  };
}

export type EmailMessageBody =
  | ConfirmEmailAddressEmail
  | ConfirmEmailAddressChangeEmail
  | NotifyEmailAddressChangedEmail
  | ResetPasswordEmail
  | ComplimentarySubscriptionEmail
  | SubscriptionDowngradeFailedEmail
  | SubscriptionDowngradeFallbackFailedEmail
  | RedditAccountNonInteractivelyDeauthorizedFromPostEmail
  | RedditAccountNonInteractivelyDeauthorizedFromDeletionEmail
  | RedditAccountNonInteractivelyDeauthorizedFromAnalyticsUpdateEmail;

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
  "subscription-downgrade-failed": buildSubscriptionDowngradeFailedEmail,
  "subscription-downgrade-fallback-failed":
    buildSubscriptionDowngradeFallbackFailedEmail,
  "reddit-account-deauthorized-on-post-attempt":
    buildRedditAccountDeauthorizedFromPostEmail,
  "reddit-account-deauthorized-on-deletion-attempt":
    buildRedditAccountDeauthorizedFromDeletionEmail,
  "reddit-account-deauthorized-on-analytics-update-attempt":
    buildRedditAccountDeauthorizedFromAnalyticsUpdateEmail,
};
