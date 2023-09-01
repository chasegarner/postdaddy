import React from "react";

import {
  Box,
  Button,
  Center,
  Heading,
  HStack,
  Select,
  Spinner,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import {
  ContentClassification,
  getContentUploadUrlParameters,
  SignedUploadParameters,
} from "../../api/content";
import * as LR from "@uploadcare/blocks";
import { Paths } from "../../routes";
import { useNavigate } from "react-router-dom";
import { FaArrowUp } from "react-icons/fa";
import { sleep } from "../../utils";
import { FiX } from "react-icons/fi";
import { useIsDesktop } from "../../hooks/desktop";
import fileUploaderRegularCssSrc from "@uploadcare/blocks/web/lr-file-uploader-inline.min.css?url";

interface BaseEvent {
  bubbles: boolean;
  cancelBubble: boolean;
  cancelable: boolean;
  composed: boolean;
  currentTarget: EventTarget | null;
  defaultPrevented: boolean;
  eventPhase: number;
  isTrusted: boolean;
  returnValue: boolean;
  srcElement: EventTarget | null;
  target: EventTarget | null;
  timeStamp: number;
}

interface LrStagedFile {
  cdnUrl: string | undefined;
  cdnUrlModifiers: string | null;
  fileSize: number;
  isImage: boolean;
  mimeType: string;
  name: string;
}

export interface LrUploadedFile {
  cdnUrl: string;
  cdnUrlModifiers: string | null;
  contentInfo: any;
  imageInfo: any | null;
  isImage: boolean;
  isStored: boolean;
  metadata: any;
  mimeType: string;
  name: string;
  originalFilename: string;
  s3Bucket: string | null;
  s3Url: string | null;
  size: number;
  uuid: string;
  videoInfo: any | null;
}

interface LrUploadStartEvent extends BaseEvent {
  detail: {
    ctx: string;
    data: LrStagedFile[];
    type: "UPLOAD_START";
  };
  type: "LR_UPLOAD_START";
}

interface LrUploadProgressEvent extends BaseEvent {
  detail: {
    ctx: string;
    data: number;
    type: "UPLOAD_PROGRESS";
  };
  type: "LR_UPLOAD_PROGRESS";
}

interface LrDataOutputEvent extends BaseEvent {
  detail: {
    ctx: string;
    data: LrUploadedFile[];
    type: "DATA_OUTPUT";
  };
  type: "LR_DATA_OUTPUT";
}

LR.registerBlocks(LR);

interface Props {
  allowMultiple: boolean;
  onUploadStart?: () => void;
  onUploadProgress?: (progress: number) => void;
  onUploadComplete?: (files: LrUploadedFile[], uuids: string[]) => void;
  onClose?: () => void;
}

export type UploaderStatus = "initial" | "uploading" | "completed";

interface InitialUploaderState {
  status: "initial";
}

interface UploadingUploaderState {
  status: "uploading";
  progress: number;
}

interface CompletedUploaderState {
  status: "completed";
  files: LrUploadedFile[];
  uuids: string[];
}

type UploaderState =
  | InitialUploaderState
  | UploadingUploaderState
  | CompletedUploaderState;

export function Uploader(props: Props) {
  const isDesktop = useIsDesktop();
  const [uploaderState, setUploaderState] = React.useState<UploaderState>({
    status: "initial",
  });

  React.useEffect(() => {
    const onUploadStart = (e: any) => {
      props.onUploadStart?.();
      setUploaderState({ status: "uploading", progress: 0 });
    };

    const handleUploadProgress = (e: any) => {
      const event: LrUploadProgressEvent = e;
      if (event.detail.data === 0) {
        return;
      }
      props.onUploadProgress?.(event.detail.data);
    };

    const handleUploadFinish = (e: any) => {
      const event: LrDataOutputEvent = e;
      const uuids = event.detail.data.map((file) => `uc_${file.uuid}`);
      props.onUploadComplete?.(event.detail.data, uuids);
      props.onClose?.();
      setUploaderState({
        status: "completed",
        files: event.detail.data,
        uuids,
      });
    };

    window.addEventListener("LR_UPLOAD_START", onUploadStart);
    window.addEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
    window.addEventListener("LR_UPLOAD_FINISH", handleUploadFinish);

    return () => {
      window.removeEventListener("LR_UPLOAD_START", onUploadStart);
      window.removeEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
      window.removeEventListener("LR_UPLOAD_FINISH", handleUploadFinish);
    };
  }, []);

  const navigate = useNavigate();
  const [params, setParams] = React.useState<
    SignedUploadParameters | "exceeded" | undefined
  >();
  const [classification, setClassification] =
    React.useState<ContentClassification>("sfw");

  const uploaderRef =
    React.useRef<JSX.IntrinsicElements["lr-upload-ctx-provider"]>(null);
  const uploaderUiRef =
    React.useRef<JSX.IntrinsicElements["lr-file-uploader-inline"]>(null);

  React.useEffect(() => {
    if (params !== "exceeded" && uploaderRef.current) {
      // @ts-expect-error
      // uploaderRef.current.setUploadMetadata({
      //   token: params?.token,
      //   classification,
      // });
    }
  }, [params, classification]);

  React.useEffect(() => {
    if (uploaderState.status === "uploading") {
      hideUploaderButtons();
      hideFileDeleteButtons();
    } else {
      showUploaderButtons();
    }

    if (uploaderState.status === "completed") {
      clearFileList();
    }
  }, [uploaderState, uploaderUiRef]);

  async function generateParameters() {
    const [success, response] = await getContentUploadUrlParameters();

    if (success) {
      if (response.status === "limit_exceeded") {
        setParams("exceeded");
      } else {
        setParams(response.params);
      }
    }
  }

  React.useEffect(() => {
    generateParameters();
  }, []);

  const clearFileList = React.useCallback(() => {
    if (uploaderUiRef) {
      const shadowRoot = uploaderUiRef.current?.shadowRoot;
      if (shadowRoot) {
        const uploadList = shadowRoot.querySelector("lr-upload-list");
        // @ts-expect-error
        uploadList?.["init$"]?.onCancel();
      }
    }
  }, [uploaderUiRef]);

  const showUploaderButtons = React.useCallback(() => {
    if (uploaderUiRef) {
      const shadowRoot = uploaderUiRef.current?.shadowRoot;
      if (shadowRoot) {
        const uploadToolbar = shadowRoot.querySelector(
          "lr-upload-list .toolbar",
        );
        if (uploadToolbar) {
          uploadToolbar
            .querySelector(".add-more-btn")
            ?.removeAttribute("hidden");
          uploadToolbar.querySelector(".cancel-btn")?.removeAttribute("hidden");
        }
      }
    }
  }, [uploaderUiRef]);

  const hideUploaderButtons = React.useCallback(() => {
    if (uploaderUiRef) {
      const shadowRoot = uploaderUiRef.current?.shadowRoot;
      if (shadowRoot) {
        const uploadToolbar = shadowRoot.querySelector(
          "lr-upload-list .toolbar",
        );
        if (uploadToolbar) {
          uploadToolbar
            .querySelector(".add-more-btn")
            ?.setAttribute("hidden", "");
          uploadToolbar
            .querySelector(".cancel-btn")
            ?.setAttribute("hidden", "");
        }
      }
    }
  }, [uploaderUiRef]);

  const hideFileDeleteButtons = React.useCallback(() => {
    if (uploaderUiRef) {
      const shadowRoot = uploaderUiRef.current?.shadowRoot;
      if (shadowRoot) {
        const deleteButtons = shadowRoot.querySelectorAll(
          "lr-upload-list lr-file-item .remove-btn",
        );
        deleteButtons.forEach((button) => {
          button.setAttribute("hidden", "");
        });
      }
    }
  }, [uploaderUiRef]);

  const hasParams = params !== undefined && params !== "exceeded";

  const colorMode = useColorModeValue(0, 1);

  return (
    <>
      {params === undefined && (
        <Center minHeight="30vh">
          <Spinner size="xl" />
        </Center>
      )}
      {params === "exceeded" && (
        <Stack align="center" justify="center">
          <Heading fontSize="4xl">Upload limit reached.</Heading>
          <Text fontSize="lg" fontWeight="medium">
            Delete unused files or update your plan for additional storage
            space.
          </Text>
          <HStack pt="5">
            <Button
              colorScheme="blue"
              leftIcon={<FaArrowUp />}
              onClick={() => navigate(Paths.Subscription)}
            >
              Upgrade
            </Button>
            {props.onClose && (
              <Button leftIcon={<FiX />} onClick={props.onClose}>
                Close
              </Button>
            )}
          </HStack>
        </Stack>
      )}
      {hasParams && (
        <>
          <Stack
            direction={isDesktop ? "column" : "column-reverse"}
            spacing="6"
          >
            <Box display="flex" flexDir="row" minHeight="30vh">
              <lr-config
                accept="image/jpeg, image/gif, image/png, image/webp, image/heic, image/heif, image/avif, image/bmp, image/tiff, video/mp4, video/quicktime"
                confirmUpload
                ctx-name="my-content"
                maxLocalFileSizeBytes={1_000_000_000}
                multipleMax={10}
                pubkey="6db2dd88de17c5a59049"
                secureExpire={`${params.expire}`}
                secureSignature={params.signature}
                sourceList="local, camera, url, facebook, gdrive, gphotos, dropbox, instagram, onedrive, box"
                store
                useCloudImageEditor={false}
                useLocalImageEditor={false}
              />
              <lr-upload-ctx-provider ctx-name="my-content" ref={uploaderRef} />
              <lr-file-uploader-inline
                css-src={fileUploaderRegularCssSrc}
                ctx-name="my-content"
                ref={uploaderUiRef}
                style={{
                  display: "block",
                  "--darkmode": `${colorMode}`,
                }}
              />
            </Box>
            <Stack
              align={isDesktop ? "center" : "flex-start"}
              direction={isDesktop ? "row" : "column"}
              spacing={isDesktop ? "6" : "3"}
            >
              <Text flex={1} fontWeight="medium" whiteSpace="nowrap">
                Media Classification:
              </Text>
              <Select
                isDisabled={uploaderState.status !== "initial"}
                onChange={(e) =>
                  setClassification(e.target.value as ContentClassification)
                }
                value={classification}
              >
                <option value={"sfw" satisfies ContentClassification}>
                  Non-Sensitive (SFW)
                </option>
                <option value={"nsfw" satisfies ContentClassification}>
                  Non-Adult NSFW
                </option>
                <option value={"adult" satisfies ContentClassification}>
                  Adult NSFW
                </option>
              </Select>
              B
            </Stack>
          </Stack>
        </>
      )}
    </>
  );
}
