import { DateTime } from "luxon";

const planTypeStrings: Record<string, string> = {
  personal: "Personal",
  premium: "Premium",
};

export function getPlanTypeString(planType: string) {
  return planTypeStrings[planType] ?? "Custom";
}

const pricingTierStrings: Record<string, string> = {
  introductory: "Introductory Forever",
};

export function getPricingTierString(tier: string | undefined) {
  if (tier === undefined) {
    return "Standard";
  }
  return pricingTierStrings[tier] ?? "Special";
}

export function formatBillingDate(
  date: string,
  timezone: string | undefined,
  use24HourTime: boolean
) {
  return DateTime.fromISO(date)
    .setLocale(navigator.language)
    .setZone(timezone)
    .toLocaleString({
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
      timeZoneName: "shortGeneric",
    });
}
