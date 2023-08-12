import { Skeleton, Stack, Text, useToast } from "@chakra-ui/react";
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
import { useStripeContext } from "../../../context/StripeContext";
import {
  reloadUserInfo,
  useContextDispatch,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { PaymentPeriod } from "../../../model/subscriptions";
import { Paths } from "../../../routes";
import { formatBillingDate } from "../../../utilities/date";
import { formatCurrency, sleep } from "../../../utils";
import { getUserFacingPlanName } from "./common";
import { StripeElementsWrapper } from "./StripeElementsWrapper";

interface OwnConfirmSubscriptionChangeModalProps {
  newSubscription: {
    plan: string;
    period: PaymentPeriod;
  };
}

type ConfirmSubscriptionChangeModalProps = ManagableDialogProps &
  OwnConfirmSubscriptionChangeModalProps;

export function ConfirmSubscriptionChangeModal(
  props: ConfirmSubscriptionChangeModalProps,
) {
  const toast = useToast();
  const navigate = useNavigate();
  const contextDispatch = useContextDispatch();
  const stripeContext = useStripeContext();

  const { timezone, use24HourTime } = useDatePreferences();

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
      props.newSubscription.period,
    );
    if (success) {
      setSubscriptionPreview(response);
    }
  }

  const okButtonTitle =
    subscriptionPreview === undefined
      ? "Confirm Update"
      : subscriptionPreview.type === "upgrade"
      ? "Upgrade Now"
      : subscriptionPreview.type === "restore"
      ? "Restore Subscription"
      : "Schedule Downgrade";

  return (
    <StripeElementsWrapper stripe={stripeContext.state.stripe}>
      <DialogBox
        title="Update Subscription"
        isOpen={props.isOpen}
        onClose={props.onClose}
        onCloseComplete={props.onCloseComplete}
        okButtonTitle={okButtonTitle}
        okButtonProps={{
          isDisabled: !subscriptionPreview || loading,
        }}
        okButtonAction={async () => {
          setLoading(true);

          const [success, response, code] = await changeSubscription(
            props.newSubscription.plan,
            props.newSubscription.period,
          );

          if (success) {
            if (
              response.preview === false &&
              response.updated === false &&
              response.type === "upgrade"
            ) {
              const stripeResult =
                await stripeContext.state.stripe?.confirmCardPayment(
                  response.payment_intent,
                );
              if (stripeResult?.error) {
                showApiError(
                  toast,
                  "Failed to update subscription",
                  stripeResult.error.message ?? "Unknown error",
                );
              } else {
                generateNotification(
                  {
                    title: "Subscription Updated",
                    description: "Your subscription has been updated.",
                    type: NotificationType.Success,
                    hasClose: true,
                  },
                  toast,
                );
                props.onClose();
                navigate(Paths.Subscription + "?subscription=upgrade");
              }
              setLoading(false);
              return;
            }
            await sleep(2000);
            await reloadUserInfo(contextDispatch);
            generateNotification(
              {
                title: "Subscription Updated",
                description: "Your subscription has been updated.",
                type: NotificationType.Success,
                hasClose: true,
              },
              toast,
            );
            navigate(Paths.Subscription);
            props.onClose();
          } else {
            showApiError(toast, "Failed to update subscription", response);
          }

          setLoading(false);
        }}
        awaiting={loading}
        modalProps={{ size: "2xl", initialFocusRef }}
      >
        <Stack>
          {!subscriptionPreview && (
            <Stack>
              <Skeleton>
                <Text>...</Text>
              </Skeleton>
              <Skeleton>
                <Text>...</Text>
              </Skeleton>
            </Stack>
          )}
          {subscriptionPreview && subscriptionPreview.type === "upgrade" && (
            <Stack>
              <Text>
                Your subscription will be upgraded to the{" "}
                {getUserFacingPlanName(props.newSubscription.plan)} Plan billed
                at{" "}
                {formatCurrency(
                  subscriptionPreview.total.amount / 100,
                  subscriptionPreview.total.currency,
                )}{" "}
                {props.newSubscription.period === "annual"
                  ? "annually"
                  : "monthly"}
                .
              </Text>
              <Text>
                Your card will be charged a prorated amount of{" "}
                {formatCurrency(
                  subscriptionPreview.proration.amount / 100,
                  subscriptionPreview.proration.currency,
                )}
                {", "}
                and you'll be upgraded immediately.
              </Text>
            </Stack>
          )}
          {subscriptionPreview && subscriptionPreview.type === "downgrade" && (
            <Stack>
              <Text>
                Your subscription will changed to the{" "}
                {getUserFacingPlanName(props.newSubscription.plan)} Plan billed
                at{" "}
                {formatCurrency(
                  subscriptionPreview.total.amount / 100,
                  subscriptionPreview.total.currency,
                )}{" "}
                {props.newSubscription.period === "annual"
                  ? "annually"
                  : "monthly"}
                .
              </Text>
              <Text>
                Changes will take effect at the end of your current billing
                period (
                {formatBillingDate(
                  subscriptionPreview.effective_date,
                  timezone,
                  use24HourTime,
                )}
                ).
              </Text>
            </Stack>
          )}
          {subscriptionPreview && subscriptionPreview.type === "restore" && (
            <Stack>
              <Text>
                Your subscription will be reverted to the{" "}
                {getUserFacingPlanName(props.newSubscription.plan)} Plan billed{" "}
                {props.newSubscription.period === "annual"
                  ? "annually"
                  : "monthly"}
                .
              </Text>
              <Text>
                Your plan will continue as-is at the end of the current billing
                period.
              </Text>
            </Stack>
          )}
        </Stack>
      </DialogBox>
    </StripeElementsWrapper>
  );
}
