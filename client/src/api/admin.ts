import { z } from "zod";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
} from "@/api/base";

const serviceRedditAccountTypeSchema = z.union([
  z.literal("indexing"),
  z.literal("indexing_sfw"),
]);
export type ServiceRedditAccountType = z.infer<
  typeof serviceRedditAccountTypeSchema
>;

const connectRedditAccountResponseSchema = z.object({
  redirect_uri: z.string(),
});
type ConnectRedditAccountResponse = z.infer<
  typeof connectRedditAccountResponseSchema
>;

export async function connectServiceRedditAccount(
  type: ServiceRedditAccountType,
): ApiResponse<ConnectRedditAccountResponse> {
  return await makePostRequest(
    makeApiEndpoint("/admin/reddit/connect-service-account"),
    connectRedditAccountResponseSchema,
  );
}

const deleteRedditServiceAccountResponseSchema = z.object({
  deleted: serviceRedditAccountTypeSchema,
});
type DeleteRedditServiceAccountResponse = z.infer<
  typeof deleteRedditServiceAccountResponseSchema
>;

export async function deleteRedditServiceAccount(
  type: ServiceRedditAccountType,
): ApiResponse<DeleteRedditServiceAccountResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint("/admin/reddit/account"),
    deleteRedditServiceAccountResponseSchema,
  );
}

const getRedditServiceAccountNamesResponseSchema = z.object({
  accounts: z.object({
    indexing: z.string().nullable(),
    indexing_sfw: z.string().nullable(),
  }),
});
type GetRedditServiceAccountNamesResponse = z.infer<
  typeof getRedditServiceAccountNamesResponseSchema
>;

export async function getRedditServiceAccountNames(): ApiResponse<GetRedditServiceAccountNamesResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/admin/reddit/account"),
    getRedditServiceAccountNamesResponseSchema,
  );
}

const adminGetEmailOrEntityIdResponseSchema = z.object({
  id: z.string(),
});
type AdminGetEmailOrEntityIdResponse = z.infer<
  typeof adminGetEmailOrEntityIdResponseSchema
>;

export async function adminGetEmailOrEntityId(
  knownId: string,
): ApiResponse<AdminGetEmailOrEntityIdResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/admin/entity/find/${knownId}`),
    adminGetEmailOrEntityIdResponseSchema,
  );
}

const adminBanUnbanUserResponseSchema = z.object({
  result: z.object({
    user: z.string(),
    status: z.union([z.literal("banned"), z.literal("unbanned")]),
  }),
});
type AdminBanUnbanUserResponse = z.infer<
  typeof adminBanUnbanUserResponseSchema
>;

export async function adminBanUser(
  knownId: string,
): ApiResponse<AdminBanUnbanUserResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/admin/user/${knownId}/ban`),
    adminBanUnbanUserResponseSchema,
  );
}

export async function adminUnbanUser(
  knownId: string,
): ApiResponse<AdminBanUnbanUserResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/admin/user/${knownId}/unban`),
    adminBanUnbanUserResponseSchema,
  );
}
