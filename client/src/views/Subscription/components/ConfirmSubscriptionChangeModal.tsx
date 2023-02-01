import { Input, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import {
  changeSubscription,
  previewChangeSubscription,
  PreviewChangeSubscriptionResponse,
} from "../../../api/subscriptions";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../../context/NotificationContext";
import {
  reloadUserInfo,
  useContextDispatch,
} from "../../../context/UserInfoContext";
import { PaymentPeriod, SubscriptionPlan } from "../../../model/subscriptions";
import { Paths } from "../../../routes";

interface OwnConfirmSubscriptionChangeModalProps {
  newSubscription: {
    plan: SubscriptionPlan;
    period: PaymentPeriod;
  };
}

type ConfirmSubscriptionChangeModalProps = ManagableDialogProps &
  OwnConfirmSubscriptionChangeModalProps;

export function ConfirmSubscriptionChangeModal(
  props: ConfirmSubscriptionChangeModalProps
) {
  const toast = useToast();
  const navigate = useNavigate();
  const contextDispatch = useContextDispatch();

  const [subscriptionPreview, setSubscriptionPreview] = React.useState<
    PreviewChangeSubscriptionResponse | undefined
  >();
  const [loading, setLoading] = React.useState(false);
  const initialFocusRef = React.useRef<any>();

  React.useEffect(() => {
    loadChangePreview();
  }, []);

  async function loadChangePreview() {
    const [success, response] = await previewChangeSubscription(
      props.newSubscription.plan,
      props.newSubscription.period
    );
    if (success) {
      setSubscriptionPreview(response);
    }
  }

  return (
    <DialogBox
      title="Update Subscription"
      isOpen={props.isOpen}
      onClose={props.onClose}
      okButtonTitle="Confirm Update"
      okButtonAction={async () => {
        setLoading(true);

        const [success, response] = await changeSubscription(
          props.newSubscription.plan,
          props.newSubscription.period
        );

        if (success) {
          await sleep(2000);
          await reloadUserInfo(contextDispatch);
          generateNotification(
            {
              title: "Subscription Updated",
              description: "Your subscription has been updated.",
              type: NotificationType.Success,
              hasClose: true,
            },
            toast
          );
          navigate(Paths.Subscription);
          close();
        } else {
          showApiError(toast, "Failed to update subscription", response);
        }

        setLoading(false);
      }}
      awaiting={loading}
      modalProps={{ size: "md", initialFocusRef }}
    >
      <Stack>
        <Text>This is a preview</Text>
        <Text>
          {subscriptionPreview && JSON.stringify(subscriptionPreview)}
        </Text>
      </Stack>
    </DialogBox>
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
