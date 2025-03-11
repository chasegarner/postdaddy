import { useReloadApplicationState } from "@/context/ApplicationStateContext";
import { AllSettings } from "@/model/app-context";
import { runPutRequest } from "@/client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "@/api/base";

async function updateSettingsRaw(
  settings: Partial<AllSettings>,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("settings"), settings);
  return makeApiResponse(response);
}

export async function updateSettings(
  settings: Partial<AllSettings>,
  reloadApplicationState: ReturnType<typeof useReloadApplicationState>,
): AsyncApiResponse<GenericSuccessResponse> {
  const [success, result, code] = await updateSettingsRaw(settings);
  if (success) {
    // TODO: This probably a bug
    await reloadApplicationState();
    return [true, result, code];
  }
  return [false, result, code];
}
