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

export const SubscriptionSelectGrid = (props: Props) => {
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
    ([type, price]) => type,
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
              name={getUserFacingPlanName(subscriptionType)}
              description={getUserFacingPlanDescription(subscriptionType)}
              key={subscriptionType}
              features={generateFeaturesList(
                prices?.features[subscriptionType],
              )}
              price={prices?.prices[cadence][subscriptionType]!}
              salePrice={prices?.sale?.prices[cadence][subscriptionType]!}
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
