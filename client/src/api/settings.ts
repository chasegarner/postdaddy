import { reloadUserInfo, useUserInfo } from "../context/UserInfoContext";
import { AllSwitches, DebugSettings } from "../model/app-context";
import { runPutRequest } from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

async function updateSettingsRaw(
  settings: Partial<AllSwitches>
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("settings"), settings);
  return makeApiResponse(response);
}

export async function updateSettings(
  settings: Partial<AllSwitches>,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"]
): AsyncApiResponse<GenericSuccessResponse> {
  const [success, result, code] = await updateSettingsRaw(settings);
  if (success) {
    await reloadUserInfo(userDispatch);
    return [true, result, code];
  }
  return [false, result, code];
}

async function _updateDebugSettings(
  settings: Partial<DebugSettings>
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("debug"), settings);
  return makeApiResponse(response);
}

export async function updateDebugSettings(
  settings: Partial<DebugSettings>,
  userDispatch: ReturnType<typeof useUserInfo>["dispatch"]
): AsyncApiResponse<GenericSuccessResponse> {
  const [success, result, code] = await _updateDebugSettings(settings);
  if (success) {
    await reloadUserInfo(userDispatch);
    return [true, result, code];
  }
  return [false, result, code];
}
