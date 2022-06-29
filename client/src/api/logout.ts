import { clearAllSpoofing } from "../team";
import { clearLoginCookies, runPostRequest } from "../utils";

export async function logout() {
  try {
    await runPostRequest(
      `https://auth.${SERVICE_URL}/v1/logout`,
      undefined,
      undefined,
      false
    );
    clearLoginCookies();
    clearAllSpoofing();
  } catch (e) {
    alert(e);
  }
  window.location.href =
    location.hostname === "localhost"
      ? "http://localhost:8080"
      : `https://${SERVICE_URL}`;
}
