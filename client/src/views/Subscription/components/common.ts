import { SubscriptionFeatures } from "../../../model/subscriptions";
import { capitalize, formatBytes } from "../../../utils";

const planTypeStrings: Record<string, string> = {
  personal: "Personal",
  premium: "Premium",
};

export function getPlanTypeString(planType: string) {
  return planTypeStrings[planType] ?? capitalize(planType);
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

export function generateFeaturesList(
  features: SubscriptionFeatures | undefined
) {
  if (features === undefined) {
    return [];
  }
  return [
    features.monthly_posts === null
      ? `Schedule unlimited posts`
      : `Schedule up to ${features.monthly_posts.toLocaleString()} posts/month`,
    features.reddit_accounts === null
      ? `Link unlimited Reddit accounts`
      : `Link up to ${features.reddit_accounts.toLocaleString()} Reddit accounts`,
    features.storage_bytes === null
      ? `Store unlimited content`
      : `Store up to ${formatBytes(features.storage_bytes)} of content`,
    features.support === "none"
      ? "No support"
      : features.support === "basic"
      ? "Basic support (2 days)"
      : "Premium support (1 day)",
  ];
}
