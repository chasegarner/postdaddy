import { Text, useToast } from "@chakra-ui/react";
import React from "react";
import { useSearchParams } from "react-router-dom";
import {
  generateNotification,
  NotificationType,
} from "../context/NotificationContext";
import { useActionModal } from "./ActionDialog";
import { AccountConnectedModal } from "../views/Onboarding/AccountConnectedModal";

export function RedditMessageLoader() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const { pushModal } = useActionModal();

  React.useEffect(() => {
    const isOnboarding = searchParams.get("onboarding") !== null;
    const account = searchParams.get("reddit_account");
    const errorCode = searchParams.get("reddit_error");
    const errorMessage = errorMessages[errorCode as ConnectionError] ?? null;

    function clearParameters() {
      if (errorCode !== null || account !== null) {
        searchParams.delete("reddit_account");
        searchParams.delete("reddit_error");
        searchParams.delete("onboarding");
        setSearchParams(searchParams);
      }
    }

    if (account !== null && account.trim() !== "") {
      if (isOnboarding) {
        pushModal(AccountConnectedModal, {
          accountName: account,
          clearState: clearParameters,
        });
      } else {
        generateNotification(
          {
            title: "Account Connected",
            description: (
              <Text>
                Successfully connected account{" "}
                <Text as="span" fontWeight="semibold">
                  {account}
                </Text>{" "}
                to PostDaddy.
              </Text>
            ),
            type: NotificationType.Success,
            hasClose: true,
          },
          toast,
        );
        clearParameters();
      }
    } else if (errorMessage !== null) {
      generateNotification(
        {
          title: "Account Not Connected",
          description: errorMessage,
          type: NotificationType.Error,
          hasClose: true,
        },
        toast,
      );
      clearParameters();
    }
  }, []);

  return null;
}

type ConnectionError = "banned" | "denied" | "unknown" | "quota";

const errorMessages: Record<ConnectionError, string> = {
  banned: "This Reddit account is banned from PostDaddy.",
  denied: "PostDaddy was denied access to the Reddit account.",
  quota:
    "Cannot link additional Reddit accounts. Upgrade your subscription to link more accounts.",
  unknown:
    "An unknown error occurred while attempting to connect a Reddit account.",
} as const;
