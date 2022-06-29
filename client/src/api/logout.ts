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
  } catch (e) {
    console.error(e);
  }
  clearLoginCookies();
  clearAllSpoofing();
  window.location.href =
    location.hostname === "localhost"
      ? "http://localhost:8080"
      : `https://${SERVICE_URL}`;
}
