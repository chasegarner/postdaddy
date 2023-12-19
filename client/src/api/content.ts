import { LifecycleStatus } from "../model/posts";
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

export interface SignedUploadParameters {
  expire: number;
  signature: string;
  token: string;
}

interface GetContentUploadUrlParametersSuccessResponse
  extends GenericSuccessResponse {
  params: SignedUploadParameters;
}

interface GetContentUploadUrlParametersLimitExceededResponse {
  status: "limit_exceeded";
}

type GetContentUploadUrlParametersResponse =
  | GetContentUploadUrlParametersSuccessResponse
  | GetContentUploadUrlParametersLimitExceededResponse;

export async function getContentUploadUrlParameters(): AsyncApiResponse<GetContentUploadUrlParametersResponse> {
  const response = await runGetRequest(
    getApiEndpoint("content/upload/get-link"),
  );
  return makeApiResponse(response, new Set([200, 402]));
}

export const CONTENT_CLASSIFICATION_VALUES = ["sfw", "nsfw", "adult"] as const;
export type ContentClassification =
  (typeof CONTENT_CLASSIFICATION_VALUES)[number];

interface BaseContentFile {
  id: string;
  upload_date: string;
  last_modified: string;
  filename: string;
  classification: ContentClassification;
  url: string;
  original_url: string;
  preview_url: string;
  size: number;
  last_posted: string | "never";
  tags: string[];
  comment: string;
  mime: string;
}

export interface ContentResolution {
  x: number;
  y: number;
}

interface ImageContentFile extends BaseContentFile {
  type: "image";
  image: {
    resolution: {
      x: number;
      y: number;
    };
    transforms: string | null;
  };
}

interface AnimatedImageContentFile extends BaseContentFile {
  type: "animation";
  image: {
    resolution: {
      x: number;
      y: number;
    };
    transforms: string | null;
  };
}

interface VideoContentFile extends BaseContentFile {
  type: "video";
  video: {
    resolution: {
      x: number;
      y: number;
    };
    transforms: string | null;
    duration: number;
    codec: string;
  };
}

export type ContentFile =
  | ImageContentFile
  | AnimatedImageContentFile
  | VideoContentFile;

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

export interface GetAllContentResponse {
  files: ContentFile[];
  cursor: string | undefined;
}

export async function getAllContent(
  by: "name" | "upload_date" | "last_posted",
  order: "ascending" | "descending",
  tag?: string,
  classification?: ContentClassification,
  type?: ContentFile["type"],
  submissionStatus?: RedditPostDestinationFilter,
): AsyncApiResponse<GetAllContentResponse> {
  const response = await runGetRequest(getApiEndpoint("content/all"), {
    by,
    order,
    tag,
    classification,
    type,
    submission_status: submissionStatus?.status,
    submission_subreddit: submissionStatus?.subreddit,
  });
  return makeApiResponse(response);
}

export async function getAllContentSubsequent(
  cursor: string,
): AsyncApiResponse<GetAllContentResponse> {
  const response = await runGetRequest(getApiEndpoint("content/all/more"), {
    next: cursor,
  });
  return makeApiResponse(response);
}

export interface GetContentFileResponse {
  file: ContentFile;
}

export async function getContentFile(
  id: string,
): AsyncApiResponse<GetContentFileResponse> {
  const response = await runGetRequest(getApiEndpoint("content"), { id });
  return makeApiResponse(response);
}

export interface CheckFilePostDependenciesResponse {
  safe: string[];
  unsafe: string[];
}

export async function checkFilePostDependencies(
  ids: string[],
): AsyncApiResponse<CheckFilePostDependenciesResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("content/pre-delete"),
    {
      files: ids,
    },
  );
  return makeApiResponse(response);
}

interface DeleteContentFilesResponse extends GenericSuccessResponse {
  files: string[];
}

export async function deleteFiles(
  ids: string[],
): AsyncApiResponse<DeleteContentFilesResponse> {
  const response = await runDeleteRequest(getApiEndpoint("content"), {
    files: ids,
  });
  return makeApiResponse(response);
}

interface UpdateContentFileResponse extends GenericSuccessResponse {
  file: ContentFile;
}

export async function updateContentClassification(
  id: string,
  classification: ContentClassification,
): AsyncApiResponse<UpdateContentFileResponse> {
  const response = await runPutRequest(
    getApiEndpoint("content/update/classification"),
    {
      id,
      classification,
    },
  );
  return makeApiResponse(response);
}

export async function updateContentFilename(
  id: string,
  name: string,
): AsyncApiResponse<UpdateContentFileResponse> {
  const response = await runPutRequest(
    getApiEndpoint("content/update/filename"),
    {
      id,
      name,
    },
  );
  return makeApiResponse(response);
}

interface UpdateContentCommentResponse extends GenericSuccessResponse {
  file: ContentFile;
}

export async function updateContentComment(
  id: string,
  comment: string,
): AsyncApiResponse<UpdateContentCommentResponse> {
  const response = await runPutRequest(
    getApiEndpoint("content/update/comment"),
    {
      id,
      comment: comment.slice(0, 255),
    },
  );
  return makeApiResponse(response);
}

interface AddTagToContentResponse extends GenericSuccessResponse {
  added: string;
}

export async function addTagToContent(
  id: string,
  tag: string,
): AsyncApiResponse<AddTagToContentResponse> {
  const response = await runPostRequest(getApiEndpoint("content/update/tags"), {
    id,
    tag,
  });
  return makeApiResponse(response);
}

interface DeleteTagFromContentResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function deleteTagFromContent(
  id: string,
  tag: string,
): AsyncApiResponse<DeleteTagFromContentResponse> {
  const response = await runDeleteRequest(
    getApiEndpoint("content/update/tags"),
    {
      id,
      tag,
    },
  );
  return makeApiResponse(response);
}

interface GetAllTagsResponse extends GenericSuccessResponse {
  tags: string[];
}

export async function getAllTags(): AsyncApiResponse<GetAllTagsResponse> {
  const response = await runGetRequest(getApiEndpoint("content/tags"));
  return makeApiResponse(response);
}

type UploadErrorCode =
  | "bad_token"
  | "bad_user"
  | "bad_type"
  | "disallowed_mime"
  | "infected"
  | "bad_metadata"
  | "filename_taken"
  | "quota_exceeded"
  | "max_duration_exceeded"
  | "max_image_size_exceeded"
  | "max_gif_size_exceeded"
  | "max_video_size_exceeded";

export interface UploadError {
  type: "error";
  id: string;
  filename: string;
  code: UploadErrorCode;
}

export interface GetUploadStatusResponse {
  items: (ContentFile | UploadError | null)[];
}

export async function getUploadStatus(
  ids: string[],
): AsyncApiResponse<GetUploadStatusResponse> {
  const response = await runGetRequest(
    getApiEndpoint("content/upload/status"),
    {
      ids,
    },
  );
  return makeApiResponse(response);
}
