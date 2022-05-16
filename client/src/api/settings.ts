import { reloadUserInfo, useUserInfo } from "../context/UserInfoContext";
import { runPutRequest } from "../utils";

export async function updateSettings(
  settings: Record<string, any>,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"]
) {
  const response = await runPutRequest(
    `https://api.${SERVICE_URL}/v1/settings`,
    settings
  );
  if (response.statusCode === 200) {
    await reloadUserInfo(userDispatch);
    return true;
  }
  return false;
}
