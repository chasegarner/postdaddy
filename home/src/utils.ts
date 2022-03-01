import request from "superagent";
import Cookies from "js-cookie";

export function storeCredentialsIfLocalhost(result: request.Response) {
  // TODO: Ensure that we're not in the prod stage
  if (window.location.hostname === "localhost") {
    Cookies.set("auth", result.body["auth"]);
    Cookies.set("refresh", result.body["refresh"]);
    window.location.replace("http://localhost:8081");
  } else {
    window.location.replace("https://app.of-tools-beta.xyz");
  }
}
