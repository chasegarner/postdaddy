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
import {
  getSubscriptionPrices,
  SubscriptionPlan,
  getCheckoutLinkForSubscription,
} from "@/api/subscriptions";
import { PromotionBanner } from "@/components/PromotionBanner";
import { SubscriptionSelectGrid } from "./components/SubscriptionSelectGrid";
import { CommonFeaturesView } from "./components/CommonFeaturesView";
import { useIsDesktop } from "@/hooks/desktop";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/Card";
import { showErrorNotification } from "@/context/NotificationContext";
import Cookies from "js-cookie";

export function PickSubscriptionView() {
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const { status, data: prices } = useQuery({
    queryKey: ["subscription", "prices", "public"],
    staleTime: 1000 * 60 * 60, // 1 hour
    queryFn: async (_info) => {
      const [success, data] = await getSubscriptionPrices();

      if (!success) {
        throw new Error("Failed to load subscription prices");
      }

      return data.subscriptions;
    },
  });

  const textColor = useColorModeValue("gray.600", "gray.400");

  if (status === "loading") {
    return (
      <Stack align="center" justify="center">
        <Spinner size="xl" />
      </Stack>
    );
  }

  if (status === "error") {
    return (
      <Card>
        <Text fontWeight={"medium"} color={"red"}>
          Failed to load subscription price data. Please try again later. If the
          issue persists, please contact support.
        </Text>
      </Card>
    );
  }

  return (
    <Box>
      {prices.sale !== undefined && (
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
            const affiliateRef = Cookies.get("ls_aff_ref");
            if (response.elig && affiliateRef) {
              const checkoutUrl = new URL(response.url);
              checkoutUrl.search = `aff_ref=${affiliateRef}`;
              window.location.href = checkoutUrl.toString();
            } else {
              window.location.href = response.url;
            }
          } else {
            showErrorNotification(toast, "Checkout Failed", response);
          }
        }}
      />
      <CommonFeaturesView />
    </Box>
  );
}
