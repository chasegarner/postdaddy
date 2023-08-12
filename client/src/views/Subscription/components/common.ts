import { SubscriptionFeatures } from "../../../model/subscriptions";
import { capitalize, formatBytes } from "../../../utils";

const planNamesToUserFacingNames: Record<string, string> = {
  basic: "Hobbyist",
  standard: "Professional",
  premium: "Small Business",
};

const pricingTierStrings: Record<string, string> = {
  introductory: "Introductory (Wave 1)",
};

export function getPricingTierString(tier: string | undefined) {
  if (tier === undefined) {
    return "Standard";
  }
  return pricingTierStrings[tier] ?? "Special";
}

export function getUserFacingPlanName(planName: string) {
  return planNamesToUserFacingNames[planName] ?? capitalize(planName);
}

export function getUserFacingPlanDescription(planName: string) {
  return (
    planNamesToUserFacingDescriptions[planName] ??
    "(Plan description unavailable.)"
  );
}

const planNamesToUserFacingDescriptions: Record<string, string> = {
  basic: "Ideal for basic self-promotion or for Reddit power users.",
  standard:
    "Recommended for growing and monitizing a personal brand through Reddit.",
  premium: "Great for managing and promoting multiple brands on Reddit.",
};

export function generateFeaturesList(
  features: SubscriptionFeatures | undefined,
) {
  if (features === undefined) {
    return [];
  }
  return [
    features.monthly_posts === null
      ? `Schedule unlimited posts`
      : `Schedule up to ${features.monthly_posts.toLocaleString()} posts`,
    features.reddit_accounts === null
      ? `Connect unlimited Reddit accounts`
      : `Connect up to ${features.reddit_accounts.toLocaleString()} Reddit accounts`,
    "Generate unique URLs for all content posts",
    features.support === "none"
      ? "No support"
      : features.support === "basic"
      ? "Priority support until 2024 (then basic support)"
      : "Priority support",
  ];
}
