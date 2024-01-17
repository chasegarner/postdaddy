import { APP_DOMAIN_NAME } from "./config";

function getCookie(cookieName: string) {
  const cookie = document.cookie
    .split(";")
    .find((item) => item.trim().startsWith(cookieName + "="));
  if (cookie === undefined) {
    return undefined;
  }
  const [_name, ...cookieFields] = cookie.split("=");
  return cookieFields.join("=");
}

function getReferralCookieSource(cookieValue: string) {
  const values = cookieValue.split("&");
  const sourceKeyValue = values.find((kv) => kv.startsWith("source="));

  if (sourceKeyValue === undefined) {
    return undefined;
  }

  const keyAndValue = sourceKeyValue.split("=");
  const referralValue = keyAndValue[1];

  if (referralValue === undefined || referralValue.trim() === "") {
    return undefined;
  }

  return referralValue;
}

function setCookie(name: string, value: string, numberOfDays: number) {
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + numberOfDays);
  const domain = APP_DOMAIN_NAME.replace(":8081", "");
  const cookieValue = `${name}=${value};expires=${expiryDate.toUTCString()};domain=.${domain};path=/;samesite=lax`;
  document.cookie = cookieValue;
}

type AdCampaign = "f1" | "f2";

type Referral = {
  source: string;
  medium: string;
  campaign: string;
};

const adCampaignToReferral: Record<AdCampaign, Referral> = {
  f1: {
    source: "google",
    medium: "cpc",
    campaign: "f1",
  },
  f2: {
    source: "google",
    medium: "cpc",
    campaign: "f2",
  },
};

function setReferralCookies() {
  const existingReferralCookie = getCookie("pd-referral");

  if (
    existingReferralCookie &&
    getReferralCookieSource(existingReferralCookie) !== undefined
  ) {
    return;
  }

  const params = new URL(window.location.href).searchParams;

  let source: string;
  let medium: string;
  let campaign: string;

  const adReferenceParameter = params.get("aref");
  const affiliateReferenceParameter = params.get("ref");

  if (adReferenceParameter !== null) {
    const match = adCampaignToReferral[adReferenceParameter as AdCampaign] ?? {
      source: "",
      medium: "",
      campaign: "",
    };
    source = match.source;
    medium = match.medium;
    campaign = match.campaign;
  } else if (affiliateReferenceParameter !== null) {
    source = "affiliate";
    medium = "direct_link";
    campaign = affiliateReferenceParameter;
  } else {
    source = params.get("utm_source") || "";
    medium = params.get("utm_medium") || "";
    campaign = params.get("utm_campaign") || "";
  }

  if (medium === "cpc") {
    const term = params.get("utm_term") || params.get("keyword") || "";
    if (term.trim() !== "") {
      const normalizedTerm = term.trim().toLowerCase().substring(0, 120);
      setCookie("pd-term", normalizedTerm, 30);
    }
  }

  const language = navigator.language;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const screenX = screen.width;
  const screenY = screen.height;
  const pixelRatio = window.devicePixelRatio;

  const utmParams = `source=${source}&medium=${medium}&campaign=${campaign}&language=${language}&timezone=${timezone}&x=${screenX}&y=${screenY}&ratio=${pixelRatio}`;
  setCookie("pd-referral", utmParams, 30);
}

setReferralCookies();
