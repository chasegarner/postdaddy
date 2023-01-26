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
import { DurationSwitcher } from "./DurationSwitcher";
import { PricingCard } from "./PricingCard";
import { FaStar } from "react-icons/fa";
import { Prices, SubscriptionPrices } from "../../model/subscriptions";
import { getSubscriptionPrices } from "../../api/subscriptions";
import { showApiError } from "../../context/NotificationContext";

interface Props {
  selectAction: (tier: string, monthly: boolean) => void;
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
      <DurationSwitcher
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
          price={prices?.prices[cadence].personal}
          salePrice={prices?.sale?.prices[cadence].personal}
          monthly={monthly}
          features={[
            "Schedule up to 150 posts per month",
            "Link 1 of your personal Reddit accounts",
            "Access to basic support (within 3 business days)",
            "Powerful new features on the way",
          ]}
          tier="personal"
          selectAction={() => props.selectAction("personal", monthly)}
        />
        <PricingCard
          name="Premium"
          description="Ideal for solo entrepraneurs."
          price={prices?.prices[cadence].premium}
          salePrice={prices?.sale?.prices[cadence].premium}
          monthly={monthly}
          features={[
            "Schedule up to 1,000 posts per month",
            "Link up to 3 of your personal Reddit accounts",
            "Access to Smart Campaigns",
            "Access to basic support (within 3 business days)",
            "Powerful new features on the way",
          ]}
          tier="premium"
          selectAction={() => props.selectAction("premium", monthly)}
        />
        <PricingCard
          name="Small Business"
          description="Combine the power of search with the job board at a discounted rate."
          price={prices?.prices[cadence].small_business}
          salePrice={prices?.sale?.prices[cadence].small_business}
          monthly={monthly}
          features={[
            "Schedule unlimited posts per month",
            "Link up to 15 Reddit accounts",
            "Access to Smart Campaigns",
            "Team support with up to 5 users",
            "Access to premium support (within 1 business day)",
            "Powerful new features on the way",
          ]}
          tier="small_business"
          selectAction={() => props.selectAction("small_business", monthly)}
        />
        <PricingCard
          name="Enterprise"
          description="Combine the power of search with the job board at a discounted rate."
          price={prices?.prices[cadence].enterprise}
          salePrice={prices?.sale?.prices[cadence].enterprise}
          monthly={monthly}
          features={[
            "Schedule unlimited posts per month",
            "Link up to 30 Reddit accounts",
            "Access to Smart Campaigns",
            "Team support with up to 50 users",
            "Access to premium support (within 1 business day)",
            "Powerful new features on the way",
          ]}
          tier="enterprise"
          selectAction={() => props.selectAction("enterprise", monthly)}
        />
      </SimpleGrid>
    </Box>
  );
};
