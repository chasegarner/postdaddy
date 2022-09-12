import { useToast } from "@chakra-ui/react";
import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getApiEndpoint } from "../api/base";
import {
  generateNotification,
  NotificationType,
} from "../context/NotificationContext";
import { reloadUserInfo, useUserInfo } from "../context/UserInfoContext";
import { runPostRequest } from "../utils";
import { LoadingView } from "./LoadingView";

export function ConfirmEmailView() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const userInfo = useUserInfo();

  React.useEffect(() => {
    confirmEmail();
  }, []);

  async function confirmEmail() {
    const authId = searchParams.get("code");

    if (authId !== null) {
      const response = await runPostRequest(
        getApiEndpoint("user/email/confirm"),
        {
          auth_id: authId,
        }
      );

      // TODO?: 404s are ignored altogether. This works in all cases except for when an email
      // change hits the TTL. In this case, a user gets no feedback on why something happened.

      if (response.status === 200) {
        generateNotification(
          {
            title: "Email Verified",
            description: "Your email address was verified!",
            type: NotificationType.Success,
            hasClose: true,
          },
          toast
        );
        reloadUserInfo(userInfo.dispatch);
      } else if (response.status === 403) {
        generateNotification(
          {
            title: "Email Verification Failed",
            description: "",
            type: NotificationType.Error,
            hasClose: false,
          },
          toast
        );
      }
    }

    navigate("/", { replace: true });
  }

  return <LoadingView />;
}
