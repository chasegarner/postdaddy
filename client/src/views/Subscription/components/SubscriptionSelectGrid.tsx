import {
  Box,
  Flex,
  SimpleGrid,
  Spinner,
  Stack,
  useToast,
} from "@chakra-ui/react";
import * as React from "react";
import { PeriodSwitcher } from "./PeriodSwitcher";
import { PricingCard } from "./PricingCard";
import { Prices, SubscriptionPrices } from "../../../model/subscriptions";
import { capitalize } from "../../../utils";
import { generateFeaturesList } from "./common";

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
  keyName: string;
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
    keyName: "standard",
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

  if (!prices) {
    return (
      <Stack align={"center"} justify={"center"}>
        <Spinner size="xl" />
      </Stack>
    );
  }

  const knownSubscriptionTypes = Object.entries(prices.prices.annual).map(
    ([type, price]) => type
  );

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
          columns={{ base: 1, lg: knownSubscriptionTypes.length }}
          spacing={{ base: "12", lg: "8" }}
          autoRows={"1fr"}
        >
          {knownSubscriptionTypes.map((subscriptionType) => (
            <PricingCard
              name={capitalize(subscriptionType)}
              description={""}
              key={subscriptionType}
              features={generateFeaturesList(
                prices?.features[subscriptionType]
              )}
              price={prices?.prices[cadence][subscriptionType]!.amount}
              salePrice={
                prices?.sale?.prices[cadence][subscriptionType]!.amount
              }
              currency={
                prices?.sale?.prices[cadence][subscriptionType]!.currency ??
                "usd"
              }
              monthly={monthly}
              plan={subscriptionType}
              current={props.current?.plan === subscriptionType}
              disabled={
                props.selected?.plan === subscriptionType &&
                props.selected?.monthly === monthly
              }
              selectAction={() => selectAction(subscriptionType, monthly)}
              buttonText={props.makeButtonText(subscriptionType, monthly)}
            />
          ))}
        </SimpleGrid>
      </Flex>
    </Box>
  );
};
