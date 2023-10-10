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

function setUtmCookie() {
  if (doesCookieExist("utm-data")) {
    return;
  }

  const params = new URL(window.location.href).searchParams;

  const utmSource = params.get("utm_source") || "";
  const utmMedium = params.get("utm_medium") || "";
  const utmCampaign = params.get("utm_campaign") || "";

  if (utmSource !== "" || utmMedium !== "" || utmCampaign !== "") {
    const utmParams = `source=${utmSource}&medium=${utmMedium}&campaign=${utmCampaign}`;
    setCookie("utm-data", utmParams, 30);
  }
}

setUtmCookie();
