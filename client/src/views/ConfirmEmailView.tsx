import { useToast } from "@chakra-ui/react";
import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getApiEndpoint } from "../api/base";
import {
  generateNotification,
  NotificationType,
} from "../context/NotificationContext";
import { useContextDispatch, reloadUserInfo } from "../context/UserInfoContext";
import { resetPageTitle, runPostRequest } from "../utils";
import { LoadingView } from "./LoadingView";

export function ConfirmEmailView() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const contextDispatch = useContextDispatch();

  React.useEffect(() => {
    resetPageTitle();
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
        reloadUserInfo(contextDispatch);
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
      } else if (response.status === 404) {
        generateNotification(
          {
            title: "Email Verification Failed",
            description:
              "The request may be expired or invalid, or the confirmation link may intended for a different account.",
            type: NotificationType.Error,
            hasClose: true,
          },
          toast,
          false
        );
      }
    }

    navigate("/", { replace: true });
  }

  return <LoadingView />;
}
