import { Heading, Stack } from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../hooks/desktop";
import { PricingCard } from "./components/PricingCard";
import {
  generateFeaturesList,
  getUserFacingPlanDescription,
  getUserFacingPlanName,
} from "./components/common";
import { Price } from "../../api/context";

export function CompOfferView() {
  const isDesktop = useIsDesktop();

  const planName = "standard";
  const monthly = true;
  const features = ["lol", "dude"];
  const price: Price = {
    amount: 1000,
    currency: "usd",
  };

  return (
    <Stack spacing={10} align={"center"}>
      <Heading
        as="h1"
        fontWeight="bold"
        size={isDesktop ? "md" : "sm"}
        textAlign="center"
      >
        You've got a free subscription offer!
      </Heading>
      <PricingCard
        buttonText={"Review Offer"}
        current={false}
        description={getUserFacingPlanDescription(planName)}
        disabled={false}
        features={features}
        key={planName}
        monthly={monthly}
        name={getUserFacingPlanName(planName)}
        plan={planName}
        price={price}
        salePrice={"Free"}
        selectAction={() => {}}
      />
    </Stack>
  );
}
