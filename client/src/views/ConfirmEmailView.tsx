import { useToast } from "@chakra-ui/react";
import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { confirmEmailAddress } from "../api/user";
import {
  showNotification,
  NotificationType,
} from "../context/NotificationContext";
import { useReloadApplicationState } from "../context/ApplicationStateContext";
import { LoadingView } from "./LoadingView";
import { resetPageTitle } from "../utilities/title";

export function ConfirmEmailView() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const reloadApplicationState = useReloadApplicationState();

  React.useEffect(() => {
    resetPageTitle();
    confirmEmail();
  }, []);

  async function confirmEmail() {
    const authId = searchParams.get("code");

    if (authId !== null) {
      const [success, _response, code] = await confirmEmailAddress(authId);

      if (success) {
        showNotification(
          {
            title: "Email Verified",
            description: "Your email address was verified!",
            type: NotificationType.Success,
            hasClose: true,
          },
          toast,
        );
        await reloadApplicationState();
      } else if (code === 403) {
        showNotification(
          {
            title: "Email Verification Failed",
            description: "",
            type: NotificationType.Error,
            hasClose: false,
          },
          toast,
        );
      } else if (code === 404) {
        showNotification(
          {
            title: "Email Verification Failed",
            description:
              "The request may be expired or invalid, or the confirmation link may intended for a different account.",
            type: NotificationType.Error,
            hasClose: true,
          },
          toast,
          {
            autoclose: false,
          },
        );
      } else {
        showNotification(
          {
            title: "Email Verification Failed",
            description: "An unknown error occurred.",
            type: NotificationType.Error,
            hasClose: false,
          },
          toast,
        );
      }
    }

    navigate("/", { replace: true });
  }

  return <LoadingView />;
}
