import {
  Box,
  Heading,
  Spinner,
  Stack,
  Text,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FaStar } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { getSubscriptionPrices } from "../../api/subscriptions";
import { PromotionBanner } from "../../components/PromotionBanner";
import { showApiError } from "../../context/NotificationContext";
import { SubscriptionPrices } from "../../model/subscriptions";
import { Paths } from "../../routes";
import { SubscriptionSelectGrid } from "./components/SubscriptionSelectGrid";
import { CommonFeaturesView } from "./components/CommonFeaturesView";
import { useIsDesktop } from "../../hooks/desktop";
import {
  SubscriptionPlan,
  getCheckoutLinkForSubscription,
} from "../../api/payment";

export function PickSubscriptionView() {
  const isDesktop = useIsDesktop();

  const navigate = useNavigate();
  const toast = useToast();

  const [prices, setPrices] = React.useState<SubscriptionPrices | undefined>();

  async function loadSubscriptionPrices() {
    const [success, data] = await getSubscriptionPrices();
    if (success) {
      setPrices(data.subscriptions);
    } else {
      setPrices(undefined);
      showApiError(toast, "Failed to load subscription prices", data);
    }
  }

  React.useEffect(() => {
    loadSubscriptionPrices();
  }, []);

  const textColor = useColorModeValue("gray.600", "gray.400");

  if (prices === undefined) {
    return (
      <Stack align="center" justify="center">
        <Spinner size="xl" />
      </Stack>
    );
  }

  return (
    <Box>
      {prices && prices.sale !== undefined && (
        <PromotionBanner icon={FaStar} mb="12" title={prices.sale.info.title}>
          {prices.sale.info.description}
        </PromotionBanner>
      )}
      <Heading
        as="h1"
        fontWeight="bold"
        size={isDesktop ? "xl" : "md"}
        textAlign="center"
      >
        Save time with PostDaddy!
      </Heading>
      <Text
        color={textColor}
        fontSize={isDesktop ? "xl" : "lg"}
        fontWeight="medium"
        mt="4"
        mx="auto"
        textAlign="center"
      >
        Subscribe to PostDaddy today to optimize and accelerate your Reddit
        workflow!
      </Text>
      <SubscriptionSelectGrid
        makeButtonText={() => "Subscribe"}
        prices={prices}
        selectAction={async (plan, monthly) => {
          const [success, response] = await getCheckoutLinkForSubscription(
            plan as SubscriptionPlan,
            monthly ? "monthly" : "annual",
          );
          if (success) {
            LemonSqueezy.Url.Open(response.url);
          }
        }}
      />
      {prices && <CommonFeaturesView />}
    </Box>
  );
}
