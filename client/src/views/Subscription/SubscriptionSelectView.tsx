import {
  Box,
  Heading,
  SimpleGrid,
  Text,
  useColorModeValue as mode,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { NiceBanner } from "../../components/NiceBanner";
import { PeriodSwitcher } from "./PeriodSwitcher";
import { PricingCard } from "./PricingCard";
import { FaStar } from "react-icons/fa";
import { Prices, SubscriptionPrices } from "../../model/subscriptions";
import { getSubscriptionPrices } from "../../api/subscriptions";
import { showApiError } from "../../context/NotificationContext";

interface Props {
  selectAction: (plan: string, monthly: boolean) => void;
}

export const SubscriptionSelectView = (props: Props) => {
  const toast = useToast();
  const [prices, setPrices] = React.useState<SubscriptionPrices | undefined>();
  const [monthly, setMonthly] = React.useState(true);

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

  const cadence: keyof Prices = monthly ? "monthly" : "annual";

  return (
    <Box as="section" py="6">
      <Heading as="h1" size="xl" fontWeight="bold" textAlign={{ sm: "center" }}>
        Save time with PostDaddy!
      </Heading>
      <Text
        mt="4"
        mx="auto"
        fontSize="xl"
        color={mode("gray.600", "gray.400")}
        textAlign={{ sm: "center" }}
      >
        Subscribe to PostDaddy today and get introductory pricing locked in for
        the lifetime of your subscription! For a limited time, get our unlimited
        plans
      </Text>
      <PeriodSwitcher
        onSwitch={(value) => setMonthly(value === "monthly")}
        mt="8"
        mb={10}
      />
      {prices && prices.sale !== undefined && (
        <NiceBanner title={prices.sale.info.title} icon={FaStar}>
          {prices.sale.info.description}
        </NiceBanner>
      )}
      <SimpleGrid
        alignItems="flex-start"
        mt={6}
        columns={{ base: 1, lg: 4 }}
        spacing={{ base: "12", lg: "8" }}
        autoRows={"1fr"}
      >
        <PricingCard
          name="Personal"
          description="For Reddit power users."
          price={prices?.prices[cadence].personal.amount}
          salePrice={prices?.sale?.prices[cadence].personal.amount}
          currency={prices?.sale?.prices[cadence].personal.currency ?? "usd"}
          monthly={monthly}
          features={[
            "Schedule up to 150 posts per month",
            "Link 1 of your personal Reddit accounts",
            "Access to basic support (within 3 business days)",
            "Powerful new features on the way",
          ]}
          plan="personal"
          selectAction={() => props.selectAction("personal", monthly)}
        />
        <PricingCard
          name="Premium"
          description="Ideal for solo entrepraneurs."
          price={prices?.prices[cadence].premium.amount}
          salePrice={prices?.sale?.prices[cadence].premium.amount}
          currency={prices?.sale?.prices[cadence].premium.currency ?? "usd"}
          monthly={monthly}
          features={[
            "Schedule up to 1,000 posts per month",
            "Link up to 3 of your personal Reddit accounts",
            "Access to Smart Campaigns",
            "Access to basic support (within 3 business days)",
            "Powerful new features on the way",
          ]}
          plan="premium"
          selectAction={() => props.selectAction("premium", monthly)}
        />
      </SimpleGrid>
    </Box>
  );
};
