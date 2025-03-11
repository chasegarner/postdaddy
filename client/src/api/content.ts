import { z } from "zod";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
} from "@/api/base";

const signedUploadParametersSchema = z.object({
  expire: z.number(),
  signature: z.string(),
  token: z.string(),
});
export type SignedUploadParameters = z.infer<
  typeof signedUploadParametersSchema
>;

const getContentUploadUrlParametersSuccessResponseSchema = z.object({
  params: signedUploadParametersSchema,
});
const getContentUploadUrlParametersLimitExceededResponseSchema = z.object({
  status: z.literal("limit_exceeded"),
});
const getContentUploadUrlParametersResponseSchema = z.union([
  getContentUploadUrlParametersLimitExceededResponseSchema,
  getContentUploadUrlParametersSuccessResponseSchema,
]);
type GetContentUploadUrlParametersResponse = z.infer<
  typeof getContentUploadUrlParametersResponseSchema
>;

export async function getContentUploadUrlParameters(): ApiResponse<GetContentUploadUrlParametersResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/content/upload"),
    getContentUploadUrlParametersResponseSchema,
  );
}

export const CONTENT_CLASSIFICATION_VALUES = ["sfw", "nsfw", "adult"] as const;
const contentClassificationSchema = z.union([
  z.literal("sfw"),
  z.literal("nsfw"),
  z.literal("adult"),
]);
export type ContentClassification = z.infer<typeof contentClassificationSchema>;

const baseContentFileSchema = z.object({
  id: z.string(),
  upload_date: z.string(),
  last_modified: z.string(),
  filename: z.string(),
  classification: contentClassificationSchema,
  url: z.string(),
  original_url: z.string(),
  preview_url: z.string(),
  size: z.number(),
  last_posted: z.union([z.string(), z.literal("never")]),
  tags: z.array(z.string()),
  comment: z.string(),
  mime: z.string(),
});

const contentResolutionSchema = z.object({
  x: z.number(),
  y: z.number(),
});
export type ContentResolution = z.infer<typeof contentResolutionSchema>;

const imageContentFileSchema = baseContentFileSchema.extend({
  type: z.literal("image"),
  image: z.object({
    resolution: contentResolutionSchema,
    transforms: z.string().nullable(),
  }),
});

const animatedImageContentFileSchema = baseContentFileSchema.extend({
  type: z.literal("animation"),
  image: z.object({
    resolution: contentResolutionSchema,
    transforms: z.string().nullable(),
  }),
});

const videoContentFileSchema = baseContentFileSchema.extend({
  type: z.literal("video"),
  video: z.object({
    resolution: contentResolutionSchema,
    transforms: z.string().nullable(),
    duration: z.number(),
    codec: z.string(),
  }),
});

const contentFileSchema = z.union([
  imageContentFileSchema,
  animatedImageContentFileSchema,
  videoContentFileSchema,
]);
export type ContentFile = z.infer<typeof contentFileSchema>;

interface ByStatusRedditPostDestinationFilter {
  subreddit?: string;
  status: "used";
}

interface NoneRedditPostDestinationFilter {
  subreddit?: string;
  status: "unused";
}

export type RedditPostDestinationFilter =
  | ByStatusRedditPostDestinationFilter
  | NoneRedditPostDestinationFilter;

const getAllContentResponseSchema = z.object({
  files: z.array(contentFileSchema),
  cursor: z.string().nullable(),
});
export type GetAllContentResponse = z.infer<typeof getAllContentResponseSchema>;

export async function getAllContent(
  by: "name" | "upload_date" | "last_posted",
  order: "ascending" | "descending",
  tag?: string,
  classification?: ContentClassification,
  type?: ContentFile["type"],
  submissionStatus?: RedditPostDestinationFilter,
): ApiResponse<GetAllContentResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/content/all"),
    getAllContentResponseSchema,
    {
      query: {
        by,
        order,
        tag,
        classification,
        type,
        submission_status: submissionStatus?.status,
        submission_subreddit: submissionStatus?.subreddit,
      },
    },
  );
}

export async function getAllContentSubsequent(
  cursor: string,
): ApiResponse<GetAllContentResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/content/all/more"),
    getAllContentResponseSchema,
    { query: { next: cursor } },
  );
}

const contentFileResponseSchema = z.object({
  file: contentFileSchema,
});
type ContentFileResponse = z.infer<typeof contentFileResponseSchema>;

export async function getContentFile(
  id: string,
): ApiResponse<ContentFileResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/content/${id}`),
    contentFileResponseSchema,
  );
}

const checkFilePostDependenciesResponseSchema = z.object({
  safe: z.array(z.string()),
  unsafe: z.array(z.string()),
});
export type CheckFilePostDependenciesResponse = z.infer<
  typeof checkFilePostDependenciesResponseSchema
>;

export async function checkFilePostDependencies(
  ids: string[],
): ApiResponse<CheckFilePostDependenciesResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint("/content/pre-delete"),
    checkFilePostDependenciesResponseSchema,
    { json: { files: ids } },
  );
}

const deleteContentFilesResponseSchema = z.object({
  files: z.array(z.string()),
});
type DeleteContentFilesResponse = z.infer<
  typeof deleteContentFilesResponseSchema
>;

export async function deleteFiles(
  ids: string[],
): ApiResponse<DeleteContentFilesResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint("/content"),
    deleteContentFilesResponseSchema,
    { json: { files: ids } },
  );
}

export async function updateContentClassification(
  id: string,
  classification: ContentClassification,
): ApiResponse<ContentFileResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/content/${id}/classification`),
    contentFileResponseSchema,
    {
      json: { classification },
    },
  );
}

export async function updateContentFilename(
  id: string,
  name: string,
): ApiResponse<ContentFileResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/content/${id}/filename`),
    contentFileResponseSchema,
    { json: { name } },
  );
}

export async function updateContentComment(
  id: string,
  comment: string,
): ApiResponse<ContentFileResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/content/${id}/comment`),
    contentFileResponseSchema,
    { json: { comment: comment.slice(0, 255) } },
  );
}

const addTagToContentResponseSchema = z.object({
  added: z.string(),
});
type AddTagToContentResponse = z.infer<typeof addTagToContentResponseSchema>;

export async function addTagToContent(
  id: string,
  tag: string,
): ApiResponse<AddTagToContentResponse> {
  return await makePostRequest(
    makeApiEndpoint(`/content/${id}/tags`),
    addTagToContentResponseSchema,
    { json: { tag } },
  );
}

const deleteTagFromContentResponseSchema = z.object({
  deleted: z.string(),
});
type DeleteTagFromContentResponse = z.infer<
  typeof deleteTagFromContentResponseSchema
>;

export async function deleteTagFromContent(
  id: string,
  tag: string,
): ApiResponse<DeleteTagFromContentResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/content/${id}/tags`),
    deleteTagFromContentResponseSchema,
    {
      json: { tag },
    },
  );
}

const getAllTagsResponseSchema = z.object({
  tags: z.array(z.string()),
});
type GetAllTagsResponse = z.infer<typeof getAllTagsResponseSchema>;

export async function getAllTags(): ApiResponse<GetAllTagsResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/content/tags"),
    getAllTagsResponseSchema,
  );
}

const uploadErrorCodeSchema = z.union([
  z.literal("bad_token"),
  z.literal("bad_user"),
  z.literal("bad_type"),
  z.literal("disallowed_mime"),
  z.literal("infected"),
  z.literal("bad_metadata"),
  z.literal("filename_taken"),
  z.literal("quota_exceeded"),
  z.literal("max_duration_exceeded"),
  z.literal("max_image_size_exceeded"),
  z.literal("max_gif_size_exceeded"),
  z.literal("max_video_size_exceeded"),
]);

const uploadErrorSchema = z.object({
  type: z.literal("error"),
  id: z.string(),
  filename: z.string(),
  code: uploadErrorCodeSchema,
});
export type UploadError = z.infer<typeof uploadErrorSchema>;

const getUploadStatusResponseSchema = z.object({
  items: z.array(z.union([contentFileSchema, uploadErrorSchema, z.null()])),
});
export type GetUploadStatusResponse = z.infer<
  typeof getUploadStatusResponseSchema
>;

export async function getUploadStatus(
  ids: string[],
): ApiResponse<GetUploadStatusResponse> {
  return await makeGetRequest(
    makeApiEndpoint("/content/upload/status"),
    getUploadStatusResponseSchema,
    {
      query: { ids },
    },
  );
}
