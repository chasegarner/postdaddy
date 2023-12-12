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
import {
  reloadUserInfo,
  useApplicationContext,
  useContextDispatch,
  useDatePreferences,
} from "../../../context/UserInfoContext";
import { PaymentPeriod } from "../../../model/subscriptions";
import { Paths } from "../../../routes";
import { formatBillingDate } from "../../../utilities/date";
import { getUserFacingPlanName } from "./common";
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

  const appContext = useApplicationContext();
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
    if (appContext.subscription.current === null) {
      return;
    }
    const [success, response, code] = await previewChangeSubscription(
      props.newSubscription.plan,
      props.newSubscription.period,
      appContext.subscription.current.plan.value,
      appContext.subscription.current.period.value,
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
      ? "Revert Subscription"
      : subscriptionPreview.type === "payment-method-required"
      ? "Add Payment Method"
      : "Downgrade Subscription";

  return (
    <DialogBox
      awaiting={loading}
      isOpen={props.isOpen}
      modalProps={{ size: "2xl", initialFocusRef }}
      okButtonAction={async () => {
        if (appContext.subscription.current === null) {
          return;
        }

        setLoading(true);

        const [success, response] = await changeSubscription(
          props.newSubscription.plan,
          props.newSubscription.period,
          appContext.subscription.current.plan.value,
          appContext.subscription.current.period.value,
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
            // TODO (Payment migration)
            setLoading(false);
            return;
          }

          if (
            response.preview === false &&
            response.updated === false &&
            response.type === "upgrade"
          ) {
            // TODO (Payment migration)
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
              {getUserFacingPlanName(props.newSubscription.plan)} Plan billed at{" "}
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
              Your payment method will be charged a prorated amount and
              you&apos;ll be upgraded immediately.
            </Text>
          </Stack>
        )}
        {subscriptionPreview && subscriptionPreview.type === "downgrade" && (
          <Stack>
            <Text>
              Your subscription will downgraded to the{" "}
              {getUserFacingPlanName(props.newSubscription.plan)} Plan billed at{" "}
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
            {subscriptionPreview.effective_date !== null && (
              <>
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
              </>
            )}
            {subscriptionPreview.effective_date === null && (
              <Text>Your new subscription will begin immediately.</Text>
            )}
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
              No payments are due until the end of the current billing period.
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
  );
}
