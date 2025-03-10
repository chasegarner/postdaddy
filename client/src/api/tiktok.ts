import { z } from "zod";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makePostRequest,
} from "@/api/base";

const connectTikTokAccountResponseSchema = z.object({
  redirect_uri: z.string(),
});
type ConnectTikTokAccountResponse = z.infer<
  typeof connectTikTokAccountResponseSchema
>;

export async function connectTikTokAccount(): ApiResponse<ConnectTikTokAccountResponse> {
  return await makePostRequest(
    makeApiEndpoint("/tiktok/connect-account"),
    connectTikTokAccountResponseSchema,
  );
}

const previewDeleteTikTokAccountResponseSchema = z.object({
  scheduled: z.number(),
});
type PreviewDeleteTikTokAccountResponse = z.infer<
  typeof previewDeleteTikTokAccountResponseSchema
>;

export async function previewDeleteRedditAccount(
  id: string,
): ApiResponse<PreviewDeleteTikTokAccountResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/tiktok/account/${id}/preview`),
    previewDeleteTikTokAccountResponseSchema,
  );
}

const deleteTikTokAccountResponseSchema = z.object({
  deleted: z.string(),
});
type DeleteTikTokAccountResponse = z.infer<
  typeof deleteTikTokAccountResponseSchema
>;

export async function deleteTikTokAccount(
  id: string,
): ApiResponse<DeleteTikTokAccountResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`tiktok/account/${id}`),
    deleteTikTokAccountResponseSchema,
  );
}
