export type ReferralSource =
  | "direct"
  | "shreddit"
  | "google"
  | "reddit"
  | "affiliate";
export type CampaignType = "self_referral" | "f1" | "f2";
export type MediumType =
  | "cpc"
  | "direct_link"
  | "sidebar"
  | "faqs"
  | "home"
  | "sticky";

export const knownReferralTypesToUserFriendlyName: Record<
  ReferralSource,
  string
> = {
  direct: "Organic",
  google: "Google AdWords",
  affiliate: "Affiliate",
  shreddit: "Shreddit.com",
  reddit: "Reddit.com",
};

export const knownCampaignTypesToUserFriendlyName: Record<
  CampaignType,
  string
> = {
  self_referral: "Organic Advertising",
  f1: "Fizzi (1st campaign)",
  f2: "Fizzi (2nd, no competitor bids)",
};

export const knownMediumTypesToUserFriendlyName: Record<MediumType, string> = {
  cpc: "Cost-per-Click Ad",
  direct_link: "Direct link",
  faqs: "FAQs page",
  sidebar: "Application sidebar",
  home: "Service homepage",
  sticky: "Stickied post",
};

export type Continent = "AF" | "NA" | "OC" | "AN" | "AS" | "EU" | "SA";

export const continentCodeToFullName: Record<Continent, string> = {
  NA: "North America",
  SA: "South America",
  EU: "Europe",
  OC: "Australia/Oceania",
  AS: "Asia",
  AF: "Africa",
  AN: "Antarctica",
};

export type CustomerType = "lead" | "cold_lead" | "hot_lead" | "conversion";

export const customerTypeToUserFriendlyString: Record<CustomerType, string> = {
  lead: "Leads",
  cold_lead: "Cold Leads",
  hot_lead: "Hot Leads",
  conversion: "Conversions",
};
