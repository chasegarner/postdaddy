const planTypeStrings: Record<string, string> = {
  personal: "Personal",
  premium: "Premium",
};

export function getPlanTypeString(planType: string) {
  return planTypeStrings[planType] ?? "Custom";
}

const pricingTierStrings: Record<string, string> = {
  introductory: "Introductory (Wave 1)",
};

export function getPricingTierString(tier: string | undefined) {
  if (tier === undefined) {
    return "Standard";
  }
  return pricingTierStrings[tier] ?? "Special";
}
