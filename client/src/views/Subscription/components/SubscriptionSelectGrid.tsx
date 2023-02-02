import {
  Box,
  Flex,
  SimpleGrid,
  useColorModeValue as mode,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { PeriodSwitcher } from "./PeriodSwitcher";
import { PricingCard } from "./PricingCard";
import { Prices, SubscriptionPrices } from "../../../model/subscriptions";

interface Props {
  prices: SubscriptionPrices | undefined;
  selectAction: (plan: string, monthly: boolean) => void;
  makeButtonText: (plan: string, monthly: boolean) => string;
  selected?: Selected;
  current?: Selected;
  initialMonthly?: boolean;
}

interface Selected {
  plan: string;
  monthly: boolean;
}

interface PricingData {
  name: string;
  description: string;
  features: string[];
  keyName: "personal" | "premium";
}

const personalPricingData: PricingData[] = [
  {
    name: "Personal",
    description: "For Reddit power users.",
    features: [
      "Schedule up to 150 posts per month",
      "Link 1 of your personal Reddit accounts",
      "Access to basic support (within 3 business days)",
      "Powerful new features on the way",
    ],
    keyName: "personal",
  },
  {
    name: "Premium",
    description: "Ideal for solo entrepreneurs.",
    features: [
      "Schedule up to 1,000 posts per month",
      "Link up to 3 of your personal Reddit accounts",
      "Access to Smart Campaigns",
      "Access to basic support (within 3 business days)",
      "Powerful new features on the way",
    ],
    keyName: "premium",
  },
];

export const SubscriptionSelectGrid = (props: Props) => {
  const toast = useToast();
  const [monthly, setMonthly] = React.useState(props.initialMonthly ?? true);

  const cadence: keyof Prices = monthly ? "monthly" : "annual";

  const { prices, selectAction } = props;

  return (
    <Box as="section" pb="6">
      <PeriodSwitcher
        initialMonthly={props.initialMonthly ?? true}
        onSwitch={(value) => setMonthly(value === "monthly")}
        mt="8"
        mb={10}
      />
      <Flex justify={"center"} align="center">
        <SimpleGrid
          mt={6}
          columns={{ base: 1, lg: personalPricingData.length }}
          spacing={{ base: "12", lg: "8" }}
          autoRows={"1fr"}
        >
          {personalPricingData.map((pricingData) => (
            <PricingCard
              name={pricingData.name}
              description={pricingData.description}
              key={pricingData.keyName}
              features={pricingData.features}
              price={prices?.prices[cadence][pricingData.keyName].amount}
              salePrice={
                prices?.sale?.prices[cadence][pricingData.keyName].amount
              }
              currency={
                prices?.sale?.prices[cadence][pricingData.keyName].currency ??
                "usd"
              }
              monthly={monthly}
              plan={pricingData.keyName}
              selected={props.current?.plan === pricingData.keyName}
              disabled={
                props.selected?.plan === pricingData.keyName &&
                props.selected?.monthly === monthly
              }
              selectAction={() => selectAction(pricingData.keyName, monthly)}
              buttonText={props.makeButtonText(pricingData.keyName, monthly)}
            />
          ))}
        </SimpleGrid>
      </Flex>
    </Box>
  );
};
