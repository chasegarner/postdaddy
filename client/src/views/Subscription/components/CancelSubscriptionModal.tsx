import React from "react";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import {
  Divider,
  Grid,
  GridItem,
  Stack,
  Text,
  Textarea,
  useToast,
} from "@chakra-ui/react";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "../../../context/NotificationContext";
import { ChurnCode, cancelSubscription } from "../../../api/subscriptions";
import {
  reloadUserInfo,
  useContextDispatch,
} from "../../../context/UserInfoContext";
import { RadioCard, RadioCardGroup } from "../../../components/RadioCardGroup";
import { useIsDesktop } from "../../../hooks/desktop";
import { sleep } from "../../../utilities/async";

interface OwnProps {
  endDate: string;
  returnToSubscriptionSettings: () => void;
}

type Props = ManagableDialogProps & OwnProps;

export function CancelSubscriptionModal(props: Props) {
  const {
    endDate,
    returnToSubscriptionSettings,
    isOpen,
    onClose,
    onCloseComplete,
  } = props;
  const isDesktop = useIsDesktop();
  const contextDispatch = useContextDispatch();
  const toast = useToast();

  const [canceling, setCanceling] = React.useState(false);
  const [reasonCode, setReasonCode] = React.useState<ChurnCode | "">("");
  const [feedback, setFeedback] = React.useState("");

  return (
    <DialogBox
      awaiting={canceling}
      cancelButtonTitle="Keep Subscription"
      isOpen={isOpen}
      okButtonAction={async () => {
        if (reasonCode === "") {
          return;
        }

        setCanceling(true);

        const [success, response] = await cancelSubscription(
          reasonCode,
          feedback,
        );
        if (success) {
          await sleep(4000);
          await reloadUserInfo(contextDispatch);
          showNotification(
            {
              title: "Subscription canceled",
              description: `Your subscription will end on ${endDate}. Thanks for using PostDaddy!`,
              type: NotificationType.Success,
              hasClose: true,
            },
            toast,
          );
          onClose();
          returnToSubscriptionSettings();
        } else {
          showErrorNotification(
            toast,
            "Failed to cancel subscription, please contact support",
            response,
          );
        }

        setCanceling(false);
      }}
      okButtonProps={{
        colorScheme: "red",
        isDisabled: reasonCode === "" || reasonCode === undefined,
      }}
      okButtonTitle="Cancel Subscription"
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title="Cancel Subscription?"
    >
      <Stack spacing={4}>
        <Text>
          Your subscription will be canceled, and you will lose access to paid
          features on {endDate}.
        </Text>
        <Text fontWeight="medium">
          Please tell us why you're canceling your subscription:
        </Text>
        <Stack>
          <RadioCardGroup value={reasonCode} onChange={setReasonCode}>
            <Grid templateColumns={isDesktop ? "1fr 1fr" : "1fr"} gap={3}>
              {Object.entries(churnCodeToDisplay).map(([code, description]) => (
                <GridItem>
                  <RadioCard value={code}>
                    <Text>{description}</Text>
                  </RadioCard>
                </GridItem>
              ))}
            </Grid>
          </RadioCardGroup>
        </Stack>
        <Stack spacing={4}>
          <Text fontWeight="medium">How can we improve?</Text>
          <Textarea
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="(optional)"
            maxLength={4096}
          />
        </Stack>
      </Stack>
    </DialogBox>
  );
}

const churnCodeToDisplay: Record<ChurnCode, string> = {
  no_longer_needed: "No longer needed",
  missing_features: "Missing features",
  difficult_to_use: "Difficult to use",
  too_expensive: "Too expensive",
  reliability_issues: "Reliability issues",
  support_issues: "Support/billing issues",
  switched_to_competitor: "Switched to competitor",
  other: "Other (please specify)",
};
