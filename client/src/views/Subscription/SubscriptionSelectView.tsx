import {
  Box,
  SimpleGrid,
  useColorModeValue as mode,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { PeriodSwitcher } from "./PeriodSwitcher";
import { PricingCard } from "./PricingCard";
import { Prices, SubscriptionPrices } from "../../model/subscriptions";

interface Props {
  prices: SubscriptionPrices | undefined;
  selectAction: (plan: string, monthly: boolean) => void;
}

export const SubscriptionSelectView = (props: Props) => {
  const toast = useToast();
  const [monthly, setMonthly] = React.useState(true);

  const cadence: keyof Prices = monthly ? "monthly" : "annual";

  const { prices, selectAction } = props;

  return (
    <Box as="section" py="6">
      <PeriodSwitcher
        onSwitch={(value) => setMonthly(value === "monthly")}
        mt="8"
        mb={10}
      />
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
