import {
  BoxProps,
  Button,
  HStack,
  Icon,
  Skeleton,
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
import { FaBuildingColumns } from "react-icons/fa6";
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
import { PaymentCard } from "../../../model/subscriptions";
import { useActionModal } from "../../../components/ActionDialog";
import { getChangePaymentMethodUrl } from "../../../api/payment";

interface Props extends BoxProps {}

export function PaymentMethodCard(props: Props) {
  const [paymentMethodLoading, setPaymentMethodLoading] = React.useState(false);
  const [paymentChangeLoading, setPaymentChangeLoading] = React.useState(false);
  // TODO: Payment Method can't be null anymore.
  const [paymentMethod, setPaymentMethod] = React.useState<
    PaymentCard | null | "error" | undefined
  >();

  const toast = useToast();
  const { showAlert } = useActionModal();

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
      <Stack height="100%" spacing={4}>
        <Stack>
          <Text fontSize="lg" fontWeight="semibold">
            Payment Method
          </Text>
          {paymentMethod === undefined && <Skeleton height="8" />}
          {paymentMethod === "error" && (
            <Text>
              Failed to load card information. Please try again later.
            </Text>
          )}
          {paymentMethod !== undefined && paymentMethod !== "error" && (
            <PaymentMethod paymentMethod={paymentMethod} />
          )}
        </Stack>
        <Button
          isDisabled={paymentMethodLoading}
          isLoading={paymentChangeLoading}
          loadingText="Loading..."
          onClick={async () => {
            setPaymentChangeLoading(true);
            const [success, response] = await getChangePaymentMethodUrl();
            if (success) {
              location.href = response.url;
            } else {
              showApiError(toast, "Can't update payment method", response);
            }
            setPaymentChangeLoading(false);
          }}
        >
          {paymentMethod === null ? "Add Payment Method" : "Update"}
        </Button>
      </Stack>
    </Card>
  );
}

function PaymentMethod({
  paymentMethod,
}: {
  paymentMethod: PaymentCard | null;
}) {
  if (paymentMethod === null) {
    return <Text>No payment method on file.</Text>;
  }
  return (
    <HStack mt={1} spacing={3}>
      <Icon as={creditCardIconMap[paymentMethod.brand]} boxSize={12} />
      {paymentMethod.last_4 !== "" && (
        <Text fontWeight="medium">**** **** **** {paymentMethod.last_4}</Text>
      )}
      {paymentMethod.last_4 === "" && (
        <Stack spacing={0}>
          <Text fontSize={"sm"} fontWeight="medium">
            Non-Card Payment Method
          </Text>
          <Text fontSize={"sm"} color={"muted"}>
            Click "Update" for details.
          </Text>
        </Stack>
      )}
    </HStack>
  );
}

const creditCardIconMap: Record<string, IconType> = {
  visa: FaCcVisa,
  mastercard: FaCcMastercard,
  amex: FaCcAmex,
  discover: FaCcDiscover,
  diners: FaCcDinersClub,
  jcb: FaCcJcb,
  unionpay: FaCreditCard,
  unknown: FaCreditCard,
  "": FaBuildingColumns,
} as const;
