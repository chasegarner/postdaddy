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
import {
  generateFeaturesList,
  getUserFacingPlanDescription,
  getUserFacingPlanName,
} from "./common";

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

export function SubscriptionSelectGrid(props: Props) {
  const [monthly, setMonthly] = React.useState(props.initialMonthly ?? true);

  const cadence: keyof Prices = monthly ? "monthly" : "annual";

  const { prices, selectAction } = props;

  if (!prices) {
    return (
      <Stack align="center" justify="center">
        <Spinner size="xl" />
      </Stack>
    );
  }

  const knownSubscriptionTypes = Object.entries(prices.prices.annual).map(
    ([type, price]) => type,
  );

  return (
    <Box as="section" pb="6">
      <PeriodSwitcher
        initialMonthly={props.initialMonthly ?? true}
        mb={10}
        mt="8"
        onSwitch={(value) => setMonthly(value === "monthly")}
      />
      <Flex align="center" justify="center">
        <SimpleGrid
          autoRows="1fr"
          columns={{ base: 1, lg: knownSubscriptionTypes.length }}
          mt={6}
          spacing={{ base: "12", lg: "8" }}
        >
          {knownSubscriptionTypes.map((subscriptionType) => (
            <PricingCard
              buttonText={props.makeButtonText(subscriptionType, monthly)}
              current={props.current?.plan === subscriptionType}
              description={getUserFacingPlanDescription(subscriptionType)}
              disabled={
                props.selected?.plan === subscriptionType &&
                props.selected?.monthly === monthly
              }
              features={generateFeaturesList(
                prices?.features[subscriptionType],
              )}
              key={subscriptionType}
              monthly={monthly}
              name={getUserFacingPlanName(subscriptionType)}
              plan={subscriptionType}
              price={prices?.prices[cadence][subscriptionType]!}
              salePrice={prices?.sale?.prices[cadence][subscriptionType]!}
              selectAction={() => selectAction(subscriptionType, monthly)}
            />
          ))}
        </SimpleGrid>
      </Flex>
    </Box>
  );
}
