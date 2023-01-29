import {
  Box,
  Button,
  HStack,
  Icon,
  Spinner,
  Stack,
  Text,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { IconType } from "react-icons";
import {
  FaCcAmex,
  FaCcDinersClub,
  FaCcDiscover,
  FaCcJcb,
  FaCcMastercard,
  FaCcVisa,
  FaChevronRight,
  FaCreditCard,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import {
  cancelSubscription,
  getPaymentMethod,
  initiatePaymentMethodChange,
  undoCancelSubscription,
} from "../../api/subscriptions";
import { useActionModal } from "../../components/ActionDialog";
import { Card } from "../../components/Card";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../context/NotificationContext";
import { useStripeContext } from "../../context/StripeContext";
import { reloadUserInfo, useUserInfo } from "../../context/UserInfoContext";
import { PaymentCard } from "../../model/subscriptions";
import { Paths } from "../../routes";
import { PriceDisplay } from "./PriceDisplay";

export function ManageSubscriptionsView() {
  const { showModal } = useActionModal();
  const navigate = useNavigate();

  const userInfo = useUserInfo();
  const subscriptionInfo = userInfo.state.currentPlan;

  const nextSubDate = DateTime.fromISO(subscriptionInfo.nextRenewDate!)
    .setLocale(navigator.language)
    .setZone(userInfo.state.userInfo.settings?.timezone ?? undefined)
    .toLocaleString({
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !userInfo.state.userInfo.settings?.use_24_hour_time,
    });

  return (
    <Stack>
      <Stack
        justify={"space-between"}
        flexDir={{ base: "column", lg: "row" }}
        spacing={6}
      >
        <Card>
        <Text fontSize="lg" fontWeight={"semibold"}>Current Plan</Text>
          <PriceDisplay
            monthly={subscriptionInfo.period === "monthly"}
            currency={subscriptionInfo.currentPrice?.currency}
            price={subscriptionInfo.currentPrice?.value}
          />
          <HStack>
            <Button onClick={() => navigate(Paths.ChangeSubscription)}>
              Change Subscription
            </Button>
            <Text>Your Plan: {subscriptionInfo.planType}</Text>
            {!subscriptionInfo.subscriptionCanceled && (
              <Button
                colorScheme={"red"}
                onClick={() =>
                  showModal({
                    title: "Cancel Subscription?",
                    children: (
                      <Text>
                        You will lose access to features on {nextSubDate}.
                      </Text>
                    ),
                    action: async (close, setLoading) => {
                      setLoading(true);
                      await cancelSubscription();
                      await reloadUserInfo(userInfo.dispatch);
                      setLoading(false);
                      close();
                    },
                    actionButtonText: "Cancel Subscription",
                    actionButtonProps: {
                      colorScheme: "red",
                    },
                  })
                }
              >
                Cancel Subscription
              </Button>
            )}
            {subscriptionInfo.subscriptionCanceled && (
              <Button
                colorScheme={"green"}
                onClick={() =>
                  showModal({
                    title: "Resume Subscription?",
                    children: (
                      <Text>
                        If resumed, your subscription will be auto-renewed on{" "}
                        {nextSubDate}.
                      </Text>
                    ),
                    action: async (close, setLoading) => {
                      setLoading(true);
                      await undoCancelSubscription();
                      await reloadUserInfo(userInfo.dispatch);
                      setLoading(false);
                      close();
                    },
                    actionButtonText: "Resume Subscription",
                    actionButtonProps: {
                      colorScheme: "green",
                    },
                  })
                }
              >
                Resume Subscription
              </Button>
            )}
          </HStack>
        </Card>
        <PaymentMethodCard />
      </Stack>
      <Card>
        <Text>Invoices</Text>
      </Card>
    </Stack>
  );
}

interface OptionCardProps {
  title: string;
  description: string;
  onClick?: () => void;
}

function PaymentMethodCard() {
  const [paymentMethodLoading, setPaymentMethodLoading] = React.useState(false);
  const [paymentChangeLoading, setPaymentChangeLoading] = React.useState(false);
  const [paymentMethod, setPaymentMethod] = React.useState<
    PaymentCard | "error" | undefined
  >();

  const stripeContext = useStripeContext();
  const toast = useToast();

  async function loadCardInfo() {
    setPaymentMethodLoading(true);
    const [success, response] = await getPaymentMethod();
    if (success) {
      setPaymentMethod(response.card);
    } else {
      setPaymentMethod("error");
    }
    setPaymentMethodLoading(false);
  }

  React.useEffect(() => {
    loadCardInfo();
  }, []);

  return (
    <Card>
      <Stack>
      <Text fontSize="lg" fontWeight={"semibold"}>Payment Method</Text>
      {paymentMethod === undefined && <Spinner />}
      {paymentMethod === "error" && (
        <Text>Failed to load card information. Please try again later.</Text>
      )}
      {paymentMethod !== undefined && paymentMethod !== "error" && <PaymentMethod paymentMethod={paymentMethod} />}
      <Button
        loadingText="Redirecting to Stripe..."
        isDisabled={paymentMethodLoading}
        isLoading={paymentChangeLoading}
        onClick={async () => {
          if (!stripeContext.state.stripe) {
            generateNotification(
              {
                title: "Can't update payment method",
                description:
                  "Could not connect to Stripe. Please try again later.",
                type: NotificationType.Error,
                hasClose: true,
              },
              toast,
              false
            );
            return;
          }
          setPaymentChangeLoading(true);
          const [success, response] = await initiatePaymentMethodChange();
          if (!success) {
            showApiError(toast, "Can't update payment method", response);
            return;
          }
          const { error } = await stripeContext.state.stripe.redirectToCheckout(
            {
              sessionId: response.session_id,
            }
          );

          if (error) {
            alert(error.message);
          }
          setPaymentChangeLoading(false);
        }}
      >
        Change Card
      </Button>
      </Stack>
    </Card>
  );
}

function PaymentMethod({ paymentMethod }: { paymentMethod: PaymentCard}) {
  return <HStack>
  <Icon as={creditCardIconMap[paymentMethod.brand]} boxSize={12} />
  <Stack spacing={"0"}>
    <Text fontWeight={"medium"}>
      **** **** **** {paymentMethod.last_4}
    </Text>
    <Text fontSize={"sm"} color={"gray.500"}>
      Expires {String(paymentMethod.exp_month).padStart(2, "0")}/{paymentMethod.exp_year}
    </Text>
  </Stack>
</HStack>
}

const cardTypeMap: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
  unknown: "Unknown",
} as const;

const creditCardIconMap: Record<string, IconType> = {
  visa: FaCcVisa,
  mastercard: FaCcMastercard,
  amex: FaCcAmex,
  discover: FaCcDiscover,
  diners: FaCcDinersClub,
  jcb: FaCcJcb,
  unionpay: FaCreditCard,
  unknown: FaCreditCard,
} as const;
