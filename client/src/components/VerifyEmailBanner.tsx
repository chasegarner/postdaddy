import { StackProps, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { resendVerificationEmail } from "../api/verify";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../context/NotificationContext";
import { useApplicationContext } from "../context/UserInfoContext";
import { Banner } from "./Banner";

interface Props extends StackProps {}

export function VerifyEmailBanner(props: Props) {
  const toast = useToast();
  const { user } = useApplicationContext();
  return (
    <Banner
      title="Confirm your email address"
      status="warning"
      description={
        <>
          You must confirm{" "}
          <Text display={"inline"} fontWeight={"semibold"}>
            {user.email}
          </Text>{" "}
          to schedule a post. Check your email for the confirmation link.
        </>
      }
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
      hstackProps={props}
    />
  );
}
