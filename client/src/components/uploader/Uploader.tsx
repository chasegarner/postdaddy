import React from "react";

import {
  Box,
  Button,
  Center,
  Heading,
  HStack,
  Progress,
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

LR.FileUploaderInline.shadowStyles = /* CSS */ `
  :host .add-more-btn {
    display: none
  }
  :host .cancel-btn {
    display: none
  }
`;

LR.registerBlocks(LR);

interface Props {
  allowMultiple: boolean;
  completedView: (files: LrUploadedFile[], uuids: string[]) => React.ReactNode;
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
      // props.onUploadStart?.();
      // setUploaderState({ status: "uploading", progress: 0 });
    };

    const handleUploadProgress = (e: any) => {
      // const event: LrUploadProgressEvent = e;
      // if (event.detail.data === 0) {
      //   return;
      // }
      // props.onUploadProgress?.(event.detail.data);
      // setUploaderState({ status: "uploading", progress: event.detail.data });
    };

    const handleUploadFinish = async (e: any) => {
      const event: LrDataOutputEvent = e;
      const uuids = event.detail.data.map((file) => `uc_${file.uuid}`);
      await sleep(5000);
      props.onUploadComplete?.(event.detail.data, uuids);
      setUploaderState({
        status: "completed",
        files: event.detail.data,
        uuids,
      });
    };

    // const uploadFail = (e: any) => {
    //   console.log("Upload has failed");
    //   console.log(e);
    // };

    // const validationError = (e: any) => {
    //   console.log("Validation error");
    //   console.log(e);
    // };

    // const handleDataOutput = async (e: any) => {
    //   console.log("Data output");
    // };

    window.addEventListener("LR_UPLOAD_START", onUploadStart);
    window.addEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
    window.addEventListener("LR_UPLOAD_FINISH", handleUploadFinish);
    // window.addEventListener("LR_UPLOAD_ERROR", uploadFail);
    // window.addEventListener("LR_VALIDATION_ERROR", validationError);
    // window.addEventListener("LR_DATA_OUTPUT", handleDataOutput);

    return () => {
      window.removeEventListener("LR_UPLOAD_START", onUploadStart);
      window.removeEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
      window.removeEventListener("LR_UPLOAD_FINISH", handleUploadFinish);
      // window.removeEventListener("LR_UPLOAD_ERROR", uploadFail);
      // window.removeEventListener("LR_VALIDATION_ERROR", validationError);
      // window.removeEventListener("LR_DATA_OUTPUT", handleDataOutput);
    };
  }, []);

  const navigate = useNavigate();
  const [params, setParams] = React.useState<
    SignedUploadParameters | "exceeded" | undefined
  >();
  const [classification, setClassification] =
    React.useState<ContentClassification>("sfw");

  const uploaderRef = React.useCallback(
    (ref: any) => {
      if (params === "exceeded") {
        return;
      }
      ref?.setUploadMetadata({
        token: params?.token,
        classification,
      });
    },
    [params, classification],
  );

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
          {uploaderState.status === "completed" &&
            props.completedView(uploaderState.files, uploaderState.uuids)}
          {uploaderState.status === "uploading" && (
            <Stack minHeight="30vh">
              <Progress hasStripe isAnimated value={uploaderState.progress} />
            </Stack>
          )}
          {uploaderState.status === "initial" && (
            <Stack
              direction={isDesktop ? "column" : "column-reverse"}
              spacing="6"
            >
              <Box display="flex" flexDir="row" minHeight="30vh">
                <lr-config
                  accept="image/jpeg, image/gif, image/png, image/webp, image/heic, image/heif, image/avif, image/bmp, image/tiff, video/mp4, video/quicktime"
                  confirmUpload={true}
                  ctx-name="my-content"
                  pubkey="6db2dd88de17c5a59049"
                  maxLocalFileSizeBytes={1000000000}
                  multipleMax={10}
                  sourceList="local, camera, url, facebook, gdrive, gphotos, dropbox, instagram, onedrive, box"
                  secureSignature={params.signature}
                  secureExpire={`${params.expire}`}
                  store={true}
                  useCloudImageEditor={false}
                  useLocalImageEditor={false}
                ></lr-config>
                <lr-upload-ctx-provider
                  ctx-name="my-content"
                  ref={uploaderRef}
                />
                <lr-file-uploader-inline
                  css-src={fileUploaderRegularCssSrc}
                  ctx-name="my-content"
                  style={{
                    display: "block",
                    "--darkmode": `${colorMode}`,
                  }}
                ></lr-file-uploader-inline>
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
              </Stack>
            </Stack>
          )}
        </>
      )}
    </>
  );
}
