import { Box, Flex, SimpleGrid, Spinner, Stack } from "@chakra-ui/react";
import * as React from "react";
import { PeriodSwitcher } from "./PeriodSwitcher";
import { PricingCard } from "./PricingCard";
import { Prices, SubscriptionPrices } from "../../../model/subscriptions";
import {
  generateFeaturesList,
  getUserFacingPlanDescription,
  getUserFacingPlanName,
} from "./common";
import { useApplicationContext } from "../../../context/UserInfoContext";

interface Props {
  prices: SubscriptionPrices | undefined;
  selectAction: (plan: string, monthly: boolean) => Promise<void>;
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
  const {
    prices,
    selectAction,
    initialMonthly,
    current,
    makeButtonText,
    selected,
  } = props;

  const { subscription } = useApplicationContext();

  const [monthly, setMonthly] = React.useState(initialMonthly ?? true);

  const cadence: keyof Prices = monthly ? "monthly" : "annual";

  if (!prices) {
    return (
      <Stack height="50vh" align="center" justify="center">
        <Spinner size="xl" />
      </Stack>
    );
  }

  const knownSubscriptionTypes = Object.entries(prices.prices.annual).map(
    ([type, _price]) => type,
  );

  return (
    <Box as="section" pb="6">
      <PeriodSwitcher
        initialMonthly={initialMonthly ?? true}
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
          {knownSubscriptionTypes.map((subscriptionType) => {
            const isComped =
              subscription.current?.comp &&
              subscription.current.plan.value === subscriptionType &&
              subscription.current.period.value ===
                (monthly ? "monthly" : "annual");
            return (
              <PricingCard
                buttonText={makeButtonText(subscriptionType, monthly)}
                current={current?.plan === subscriptionType}
                description={getUserFacingPlanDescription(subscriptionType)}
                disabled={
                  selected?.plan === subscriptionType &&
                  selected?.monthly === monthly
                }
                features={generateFeaturesList(
                  prices?.features[subscriptionType],
                )}
                key={subscriptionType}
                monthly={monthly}
                name={getUserFacingPlanName(subscriptionType)}
                plan={subscriptionType}
                price={
                  isComped
                    ? { amount: 0, currency: "usd" }
                    : prices?.prices[cadence][subscriptionType]
                }
                salePrice={
                  isComped
                    ? "Free"
                    : prices?.sale?.prices[cadence][subscriptionType]
                }
                selectAction={async () =>
                  await selectAction(subscriptionType, monthly)
                }
              />
            );
          })}
        </SimpleGrid>
      </Flex>
    </Box>
  );
}
