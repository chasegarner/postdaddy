import { z } from "zod";
import { LifecycleStatus } from "@/model/posts";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
  nullResponse,
} from "@/api/base";

const connectRedditAccountResponseSchema = z.object({
  redirect_uri: z.string(),
});
type ConnectRedditAccountResponse = z.infer<
  typeof connectRedditAccountResponseSchema
>;

export async function connectRedditAccount(): ApiResponse<ConnectRedditAccountResponse> {
  return await makePostRequest(
    makeApiEndpoint("reddit/connect-account"),
    connectRedditAccountResponseSchema,
  );
}

const previewRemoveRedditAccountResponseSchema = z.object({
  scheduled: z.number(),
});
type PreviewRemoveRedditAccountResponse = z.infer<
  typeof previewRemoveRedditAccountResponseSchema
>;

export async function previewDeleteRedditAccount(
  username: string,
): ApiResponse<PreviewRemoveRedditAccountResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/reddit/account/${username}/preview`),
    previewRemoveRedditAccountResponseSchema,
  );
}

const removeRedditAccountResponseSchema = z.object({
  deleted: z.string(),
});
type RemoveRedditAccountResponse = z.infer<
  typeof removeRedditAccountResponseSchema
>;

export async function removeRedditAccount(
  username: string,
): ApiResponse<RemoveRedditAccountResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/reddit/account/${username}`),
    removeRedditAccountResponseSchema,
  );
}

const linkRedgifsAccountToRedditAccountResponseSchema = z.object({
  linked: z.string(),
});
type LinkRedgifsAccountToRedditAccountResponse = z.infer<
  typeof linkRedgifsAccountToRedditAccountResponseSchema
>;

export async function linkRedgifsAccountToRedditAccount(
  redditUsername: string,
  redgifsUsername: string,
): ApiResponse<LinkRedgifsAccountToRedditAccountResponse> {
  return await makePutRequest(
    makeApiEndpoint(
      `/reddit/account/${redditUsername}/link/redgifs/account/${redgifsUsername}`,
    ),
    linkRedgifsAccountToRedditAccountResponseSchema,
  );
}

export async function unlinkRedgifsAccountFromRedditAccount(
  redditUsername: string,
): ApiResponse<null> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/reddit/account/${redditUsername}/link/redgifs`),
    nullResponse,
  );
}

const redditAccountSettingsSchema = z.object({
  username: z.string(),
  redgifs_account: z.string().nullable(),
});
const redditAccountSettingsResponseSchema = z.object({
  settings: redditAccountSettingsSchema,
});
type RedditAccountSettingsResponse = z.infer<
  typeof redditAccountSettingsResponseSchema
>;

export async function getRedditAccountSettings(
  redditUsername: string,
): ApiResponse<RedditAccountSettingsResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/reddit/account/${redditUsername}/settings`),
    redditAccountSettingsResponseSchema,
  );
}

const getRedditAccountFiltersResponseSchema = z.object({
  accounts: z.array(z.string()),
});
type GetRedditAccountFiltersResponse = z.infer<
  typeof getRedditAccountFiltersResponseSchema
>;

export async function getRedditAccountFilters(
  status?: LifecycleStatus,
): ApiResponse<GetRedditAccountFiltersResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/reddit/accounts"),
    getRedditAccountFiltersResponseSchema,
    { query: { status } },
  );
}
