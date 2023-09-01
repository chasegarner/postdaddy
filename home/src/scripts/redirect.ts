import Cookies from "js-cookie";
import type { LocalhostLoginResponse } from "./auth";
import { APP_DOMAIN_NAME } from "./config";

export function storeCredentialsIfLocalhost(data: LocalhostLoginResponse) {
  if (window.location.hostname.endsWith(".internal")) {
    Cookies.set("auth", data.auth, {
      domain: window.location.hostname,
    });
    Cookies.set("refresh", data.refresh, {
      domain: window.location.hostname,
    });
    Cookies.set("logged-in", "true", {
      domain: window.location.hostname,
    });
    Cookies.set("csrf", data.csrf, {
      domain: window.location.hostname,
    });
  }
}

export function redirectToMainApp(replace: boolean = true) {
  const scheme = window.location.protocol === "https:" ? "https:" : "http:";
  if (replace) {
    window.location.replace(`${scheme}//app.${APP_DOMAIN_NAME}`);
  } else {
    window.location.href = `${scheme}//app.${APP_DOMAIN_NAME}`;
  }
}
