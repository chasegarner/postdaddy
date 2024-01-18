import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "../client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

interface ConnectRedditAccountResponse {
  redirect_uri: string;
}

export type ServiceRedditAccountType = "indexing" | "indexing_sfw";

export async function connectServiceRedditAccount(
  type: ServiceRedditAccountType,
): AsyncApiResponse<ConnectRedditAccountResponse> {
  const response = await runPostRequest(
    getApiEndpoint("admin/reddit/connect-service-account"),
    {
      type,
    },
  );
  return makeApiResponse(response);
}

interface DeleteRedditServiceAccountResponse extends GenericSuccessResponse {
  deleted: ServiceRedditAccountType;
}

export async function deleteRedditServiceAccount(
  type: ServiceRedditAccountType,
): AsyncApiResponse<DeleteRedditServiceAccountResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("admin/reddit/account"),
    {
      type,
    },
  );
  return makeApiResponse(response);
}

interface GetRedditServiceAccountNamesResponse extends GenericSuccessResponse {
  accounts: Record<ServiceRedditAccountType, string | null>;
}

export async function getRedditServiceAccountNames(): AsyncApiResponse<GetRedditServiceAccountNamesResponse> {
  const response = await runGetRequest(getApiEndpoint("admin/reddit/account"));
  return makeApiResponse(response);
}

type AdminGetEmailOrEntityIdResponse = GenericSuccessResponse & {
  id: string;
};

export async function adminGetEmailOrEntityId(
  knownId: string,
): AsyncApiResponse<AdminGetEmailOrEntityIdResponse> {
  const response = await runGetRequest(getApiEndpoint("admin/entity/find"), {
    id: knownId,
  });
  return makeApiResponse(response);
}

type AdminBanUserResponse = GenericSuccessResponse & {
  result: {
    user: string;
    status: "banned";
  };
};

export async function adminBanUser(
  knownId: string,
): AsyncApiResponse<AdminBanUserResponse> {
  const response = await runPutRequest(getApiEndpoint("admin/user/ban"), {
    id: knownId,
  });
  return makeApiResponse(response);
}

type AdminUnbanUserResponse = GenericSuccessResponse & {
  result: {
    user: string;
    status: "unbanned";
  };
};

export async function adminUnbanUser(
  knownId: string,
): AsyncApiResponse<AdminUnbanUserResponse> {
  const response = await runPutRequest(getApiEndpoint("admin/user/unban"), {
    id: knownId,
  });
  return makeApiResponse(response);
}
