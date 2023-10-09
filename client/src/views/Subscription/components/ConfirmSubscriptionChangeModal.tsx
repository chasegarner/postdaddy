import { Skeleton, Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import {
  changeSubscription,
  initiatePaymentMethodChange,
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
import { getUserFacingPlanName } from "./common";
import { StripeElementsWrapper } from "./StripeElementsWrapper";
import { sleep } from "../../../utilities/async";
import { formatCurrency } from "../../../utilities/string";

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
    const [success, response, code] = await previewChangeSubscription(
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
      : subscriptionPreview.type === "payment-method-required"
      ? "Add Payment Method"
      : "Schedule Downgrade";

  return (
    <StripeElementsWrapper stripe={stripeContext.state.stripe}>
      <DialogBox
        awaiting={loading}
        isOpen={props.isOpen}
        modalProps={{ size: "2xl", initialFocusRef }}
        okButtonAction={async () => {
          setLoading(true);

          const [success, response] = await changeSubscription(
            props.newSubscription.plan,
            props.newSubscription.period,
          );

          if (success) {
            if (subscriptionPreview?.type !== response.type) {
              generateNotification(
                {
                  title: "Subscription Update Failed",
                  description:
                    "Your subscription was updated in another session. Please reload the page and try again.",
                  type: NotificationType.Error,
                  hasClose: true,
                },
                toast,
              );
              setLoading(false);
              return;
            }

            if (response.type === "payment-method-required") {
              const [success, response] = await initiatePaymentMethodChange();
              if (!success) {
                showApiError(toast, "Can't update payment method", response);
                setLoading(false);
                return;
              }

              if (stripeContext.state.stripe == undefined) {
                generateNotification(
                  {
                    title: "Subscription Update Failed",
                    description:
                      "Failed to connect to Stripe. Please try again later.",
                    type: NotificationType.Error,
                    hasClose: true,
                  },
                  toast,
                );
                setLoading(false);
                return;
              }

              const { error } =
                await stripeContext.state.stripe.redirectToCheckout({
                  sessionId: response.session_id,
                });

              if (error) {
                generateNotification(
                  {
                    title: "Subscription Update Failed",
                    description:
                      "Failed to connect to Stripe. Please try again later.",
                    type: NotificationType.Error,
                    hasClose: true,
                  },
                  toast,
                );
              }
              setLoading(false);
              return;
            }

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
                navigate(`${Paths.Subscription}?subscription=upgrade`);
              }
              setLoading(false);
              return;
            }
            await sleep(5_000);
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
        okButtonProps={{
          isDisabled: !subscriptionPreview || loading,
        }}
        okButtonTitle={okButtonTitle}
        onClose={props.onClose}
        onCloseComplete={props.onCloseComplete}
        title="Update Subscription"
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
                {subscriptionPreview.total.currency.toUpperCase()}{" "}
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
                )}{" "}
                {subscriptionPreview.proration.currency.toUpperCase()}
                {", "}
                and you&apos;ll be upgraded immediately.
              </Text>
            </Stack>
          )}
          {subscriptionPreview && subscriptionPreview.type === "downgrade" && (
            <Stack>
              <Text>
                Your subscription will downgraded to the{" "}
                {getUserFacingPlanName(props.newSubscription.plan)} Plan billed
                at{" "}
                {formatCurrency(
                  subscriptionPreview.total.amount / 100,
                  subscriptionPreview.total.currency,
                )}{" "}
                {subscriptionPreview.total.currency.toUpperCase()}{" "}
                {props.newSubscription.period === "annual"
                  ? "annually"
                  : "monthly"}
                .
              </Text>
              <Text>
                The new subscription will begin at the end of your current
                billing period for your current subscription (
                {formatBillingDate(
                  subscriptionPreview.effective_date,
                  timezone,
                  use24HourTime,
                )}
                ).
              </Text>
              <Text>
                You will not be charged until your new subscription begins.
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
          {subscriptionPreview &&
            subscriptionPreview.type === "payment-method-required" && (
              <Stack>
                <Text>
                  You must add a payment method to change your subscription.
                </Text>
              </Stack>
            )}
        </Stack>
      </DialogBox>
    </StripeElementsWrapper>
  );
}
