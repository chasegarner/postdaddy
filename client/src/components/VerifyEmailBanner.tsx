import { useToast } from "@chakra-ui/react";
import React from "react";
import { resendVerificationEmail } from "../api/verify";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../context/NotificationContext";
import { Banner } from "./Banner";

export function VerifyEmailBanner() {
  const toast = useToast();
  return (
    <Banner
      title="Confirm your email address"
      status="warning"
      description="You must confirm your email address to schedule a post."
      allowClose={false}
      buttonTitle={"Resend Confirmation Email"}
      buttonOnClick={async () => {
        const [success, response] = await resendVerificationEmail();
        if (success) {
          generateNotification(
            {
              title: "Confirmation email resent",
              description: "Check your email for the confirmation link.",
              type: NotificationType.Informational,
              hasClose: true,
            },
            toast
          );
        } else {
          showApiError(toast, "Failed to resend verification email", response);
        }
      }}
    />
  );
}
