import { z } from "zod";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
} from "@/api/base";

const connectRedgifsAccountResponseSchema = z.object({
  redirect_uri: z.string(),
});
type ConnectRedgifsAccountResponse = z.infer<
  typeof connectRedgifsAccountResponseSchema
>;

export async function connectRedgifsAccount(): ApiResponse<ConnectRedgifsAccountResponse> {
  return await makePostRequest(
    makeApiEndpoint("/redgifs/connect-account"),
    connectRedgifsAccountResponseSchema,
  );
}

const deleteRedgifsAccountResponseSchema = z.object({
  deleted: z.string(),
});
type DeleteRedgifsAccountResponse = z.infer<
  typeof deleteRedgifsAccountResponseSchema
>;

export async function deleteRedgifsAccount(
  username: string,
): ApiResponse<DeleteRedgifsAccountResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/redgifs/account/${username}`),
    deleteRedgifsAccountResponseSchema,
  );
}

const redgifsAccountSettingsSchema = z.object({
  sexuality: z.string().nullable(),
  tags: z.array(z.string()),
  private: z.boolean(),
  keep_audio: z.boolean(),
  linked_reddit_accounts: z.array(z.string()),
});
export type RedgifsAccountSettings = z.infer<
  typeof redgifsAccountSettingsSchema
>;

const getRedgifsAccountSettingsResponseSchema = z.object({
  settings: redgifsAccountSettingsSchema,
});
type GetRedgifsAccountSettingsResponse = z.infer<
  typeof getRedgifsAccountSettingsResponseSchema
>;

export async function getRedgifsAccountSettings(
  username: string,
): ApiResponse<GetRedgifsAccountSettingsResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/redgifs/account/${username}/settings`),
    getRedgifsAccountSettingsResponseSchema,
  );
}

export async function linkRedgifsAccountToSocialAccounts(
  username: string,
  redditAccounts: string[],
): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint(`/redgifs/account/${username}/link`),
    z.null(),
    { json: { reddit: redditAccounts } },
  );
}
