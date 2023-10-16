import { APP_DOMAIN_NAME } from "./config";

function doesCookieExist(cookieName: string) {
  return document.cookie
    .split(";")
    .some((item) => item.trim().startsWith(cookieName + "="));
}

function setCookie(name: string, value: string, numberOfDays: number) {
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + numberOfDays);
  const domain = APP_DOMAIN_NAME.replace(":8081", "");
  const cookieValue = `${name}=${value};expires=${expiryDate.toUTCString()};domain=.${domain};path=/;samesite=lax`;
  console.log(cookieValue);
  document.cookie = cookieValue;
}

function setReferralCookie() {
  if (doesCookieExist("pd-referral")) {
    return;
  }

  const params = new URL(window.location.href).searchParams;

  const utmSource = params.get("utm_source") || "";
  const utmMedium = params.get("utm_medium") || "";
  const utmCampaign = params.get("utm_campaign") || "";
  const language = navigator.language;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const screenX = screen.width;
  const screenY = screen.height;
  const pixelRatio = window.devicePixelRatio;

  const utmParams = `source=${utmSource}&medium=${utmMedium}&campaign=${utmCampaign}&language=${language}&timezone=${timezone}&x=${screenX}&y=${screenY}&ratio=${pixelRatio}`;
  setCookie("pd-referral", utmParams, 30);
}

setReferralCookie();
