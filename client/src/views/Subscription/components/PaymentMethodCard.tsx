import {
  BoxProps,
  Button,
  HStack,
  Icon,
  Skeleton,
  Spinner,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { IconType } from "react-icons";
import {
  FaCcAmex,
  FaCcDinersClub,
  FaCcDiscover,
  FaCcJcb,
  FaCcMastercard,
  FaCcVisa,
  FaCreditCard,
} from "react-icons/fa";
import {
  getPaymentMethod,
  initiatePaymentMethodChange,
} from "../../../api/subscriptions";
import { Card } from "../../../components/Card";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../../context/NotificationContext";
import { useStripeContext } from "../../../context/StripeContext";
import { PaymentCard } from "../../../model/subscriptions";

interface Props extends BoxProps {}

export function PaymentMethodCard(props: Props) {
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
    <Card {...props}>
      <Stack height={"100%"} justify={"space-between"}>
        <Text fontSize="lg" fontWeight={"semibold"}>
          Payment Method
        </Text>
        {paymentMethod === undefined && <Skeleton height={"8"} />}
        {paymentMethod === "error" && (
          <Text>Failed to load card information. Please try again later.</Text>
        )}
        {paymentMethod !== undefined && paymentMethod !== "error" && (
          <PaymentMethod paymentMethod={paymentMethod} />
        )}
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
            const { error } =
              await stripeContext.state.stripe.redirectToCheckout({
                sessionId: response.session_id,
              });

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

function PaymentMethod({ paymentMethod }: { paymentMethod: PaymentCard }) {
  return (
    <HStack spacing={3}>
      <Icon as={creditCardIconMap[paymentMethod.brand]} boxSize={12} />
      <Stack spacing={"0"}>
        <Text fontWeight={"medium"}>**** **** **** {paymentMethod.last_4}</Text>
        <Text fontSize={"sm"} color={"gray.500"}>
          Expires {String(paymentMethod.exp_month).padStart(2, "0")}/
          {paymentMethod.exp_year}
        </Text>
      </Stack>
    </HStack>
  );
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
