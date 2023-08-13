import Cookies from "js-cookie";
import { clearAllSpoofing } from "../team";
import { runPostRequest } from "../utils";
import { getAuthEndpoint } from "./base";

export async function logout() {
  clearAllSpoofing();
  try {
    await runPostRequest(
      getAuthEndpoint("logout"),
      undefined,
      undefined,
      false,
    );
  } catch (error) {
    console.error(error);
  }
  leaveApp();
}

async function leaveApp() {
  clearLoginCookies();
  const scheme = window.location.protocol === "https:" ? "https:" : "http:";
  const port = window.location.port === "8081" ? ":8080" : "";
  const hostname = window.location.hostname.replace("app.", "");
  window.location.href = `${scheme}//${hostname}${port}/sign-in`;
}

function clearLoginCookies() {
  const domain = window.location.hostname.replace("app.", "");
  Cookies.remove("auth", {
    domain,
  });
  Cookies.remove("refresh", { domain });
  Cookies.remove("logged-in", { domain });
  Cookies.remove("csrf", { domain });
}
