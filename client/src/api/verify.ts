import { useToast } from "@chakra-ui/react";
import {
  generateNotification,
  NotificationType,
} from "../context/NotificationContext";
import { runPostRequest } from "../utils";

export const resendVerificationEmail = async (
  toast: ReturnType<typeof useToast>
) => {
  const response = await runPostRequest(
    `https://api.${SERVICE_URL}/v1/user/email/resend-verify`
  );
  if (response.status === 200) {
    generateNotification(
      {
        title: "Confirmation email resent",
        description: "Check your email for the confirmation link.",
        type: NotificationType.Informational,
        hasClose: true,
      },
      toast
    );
  }
};
