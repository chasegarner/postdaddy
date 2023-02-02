import { Input, Stack, Text, useToast } from "@chakra-ui/react";
import { useStripe } from "@stripe/react-stripe-js";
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
} from "../../../context/UserInfoContext";
import { PaymentPeriod, SubscriptionPlan } from "../../../model/subscriptions";
import { Paths } from "../../../routes";
import { formatCurrency } from "../../../utils";
import { StripeElementsWrapper } from "./StripeElementsWrapper";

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
  const stripeContext = useStripeContext();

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
    <StripeElementsWrapper stripe={stripeContext.state.stripe}>
      <DialogBox
        title="Update Subscription"
        isOpen={props.isOpen}
        onClose={props.onClose}
        okButtonTitle="Confirm Update"
        okButtonAction={async () => {
          setLoading(true);

          const [success, response, code] = await changeSubscription(
            props.newSubscription.plan,
            props.newSubscription.period
          );

          if (success) {
            if (
              response.preview === false &&
              response.updated === false &&
              response.type === "upgrade"
            ) {
              const stripeResult =
                await stripeContext.state.stripe?.confirmCardPayment(
                  response.payment_intent
                );
              if (stripeResult?.error) {
                showApiError(
                  toast,
                  "Failed to update subscription",
                  stripeResult.error.message ?? "Unknown error"
                );
              } else {
                props.onClose();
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
              toast
            );
            navigate(Paths.Subscription);
            props.onClose();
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
            {subscriptionPreview && subscriptionPreview.type === "upgrade" && (
              <>
                <Text>
                  Your new {props.newSubscription.period} price is{" "}
                  {formatCurrency(
                    subscriptionPreview.total.amount / 100,
                    subscriptionPreview.total.currency
                  )}
                  .
                </Text>
                <Text>
                  Your card will be charged{" "}
                  {formatCurrency(
                    subscriptionPreview.debit.amount / 100,
                    subscriptionPreview.debit.currency
                  )}{" "}
                  and you'll be upgraded immediately.
                </Text>
                <Text>
                  {formatCurrency(
                    subscriptionPreview.credit.amount / 100,
                    subscriptionPreview.credit.currency
                  )}
                </Text>
              </>
            )}
          </Text>
        </Stack>
      </DialogBox>
    </StripeElementsWrapper>
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
