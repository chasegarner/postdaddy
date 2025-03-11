import { useReloadApplicationState } from "@/context/ApplicationStateContext";
import { AllSettings } from "@/model/app-context";
import {
  ApiResponse,
  makeApiEndpoint,
  makePutRequest,
  nullResponse,
} from "@/api/base";

async function updateSettingsRaw(
  settings: Partial<AllSettings>,
): ApiResponse<null> {
  return await makePutRequest(makeApiEndpoint("/user/settings"), nullResponse, {
    json: { settings },
  });
}

export async function updateSettings(
  settings: Partial<AllSettings>,
  reloadApplicationState: ReturnType<typeof useReloadApplicationState>,
): ApiResponse<null> {
  const response = await updateSettingsRaw(settings);
  if (response.status === "success") {
    // TODO: This probably a bug
    await reloadApplicationState();
  }
  return response;
}
