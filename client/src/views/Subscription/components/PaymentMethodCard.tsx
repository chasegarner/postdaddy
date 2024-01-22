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
  getChangePaymentMethodUrl,
} from "../../../api/subscriptions";
import { Card } from "../../../components/Card";
import { showErrorNotification } from "../../../context/NotificationContext";
import { PaymentCard } from "../../../model/subscriptions";
import { useQuery } from "@tanstack/react-query";

interface Props extends BoxProps {}

export function PaymentMethodCard(props: Props) {
  const [paymentChangeLoading, setPaymentChangeLoading] = React.useState(false);
  const toast = useToast();

  const { status, data: paymentMethod } = useQuery({
    queryKey: ["user", "subscription", "payment_method"],
    staleTime: 1000 * 60 * 60, // 1 hour
    queryFn: async (_info) => {
      const [success, response] = await getPaymentMethod();

      if (!success) {
        throw new Error("Failed to load payment method");
      }

      return response.card;
    },
  });

  return (
    <Card {...props}>
      <Stack height="100%" spacing={4}>
        <Stack>
          <Text fontSize="lg" fontWeight="semibold">
            Payment Method
          </Text>
          {status === "loading" && <Skeleton height="8" />}
          {status === "error" && (
            <Text>
              Failed to load card information. Please try again later.
            </Text>
          )}
          {status === "success" && (
            <PaymentMethod paymentMethod={paymentMethod} />
          )}
        </Stack>
        <Button
          isDisabled={status === "loading"}
          isLoading={paymentChangeLoading}
          loadingText="Loading..."
          onClick={async () => {
            setPaymentChangeLoading(true);
            const [success, response] = await getChangePaymentMethodUrl();
            if (success) {
              location.href = response.url;
            } else {
              showErrorNotification(
                toast,
                "Can't update payment method",
                response,
              );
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

function PaymentMethod({ paymentMethod }: { paymentMethod: PaymentCard }) {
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
