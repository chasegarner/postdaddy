import { z } from "zod";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
} from "@/api/base";
import { ThirdPartyUploadProvider } from "@/model/app-context";

const getUploadedContentDataResponseSchema = z.object({
  info: z.object({
    linked_post_count: z.number(),
    deleted: z.boolean(),
  }),
});
export type GetUploadedContentDataResponse = z.infer<
  typeof getUploadedContentDataResponseSchema
>;

// export interface GetUploadedContentDataNotFoundError {
//   status: "not-found";
//   info: null;
// }

// TODO: GetUploadedContentDataNotFoundError as an expected error response
export async function getUploadedContentData(
  service: ThirdPartyUploadProvider,
  url: string,
  postId: string,
  username?: string,
): ApiResponse<GetUploadedContentDataResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/upload/data"),
    getUploadedContentDataResponseSchema,
    {
      query: {
        service,
        url,
        username,
        post: postId,
      },
    },
  );
}

const deleteUploadedContentResponseSchema = z.object({
  deleted: z.string(),
});
type DeleteUploadedContentResponse = z.infer<
  typeof deleteUploadedContentResponseSchema
>;

export async function deleteUploadedContent(
  service: ThirdPartyUploadProvider,
  url: string,
  postId: string,
  username?: string,
): ApiResponse<DeleteUploadedContentResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint("/upload/delete"),
    deleteUploadedContentResponseSchema,
    {
      json: {
        service,
        url,
        username,
        post: postId,
      },
    },
  );
}
