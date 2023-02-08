import React, { Suspense } from "react";

import {
  Box,
  Button,
  Heading,
  HStack,
  Progress,
  Spinner,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import {
  getContentUploadUrlParameters,
  SignedUploadParameters,
} from "../../api/content";
import * as LR from "@uploadcare/blocks";
import st from "./Uploader.module.css";
import { Paths } from "../../routes";
import { useNavigate } from "react-router-dom";
import { FaArrowUp } from "react-icons/fa";
import { sleep } from "../../utils";
import { FiX } from "react-icons/fi";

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
  const [uploaderState, setUploaderState] = React.useState<UploaderState>({
    status: "initial",
  });

  React.useEffect(() => {
    console.log("Use effect called");

    const onUploadStart = (e: any) => {
      console.log("Upload has started");
      props.onUploadStart?.();
      setUploaderState({ status: "uploading", progress: 0 });
    };

    const handleUploadProgress = (e: any) => {
      console.log("Upload progress");
      const event: LrUploadProgressEvent = e;
      if (event.detail.data === 0) {
        return;
      }
      props.onUploadProgress?.(event.detail.data);
      setUploaderState({ status: "uploading", progress: event.detail.data });
    };

    const handleUploadFinish = async (e: any) => {
      console.log("Upload has finished");
      const event: LrDataOutputEvent = e;
      const uuids = event.detail.data.map((file) => "uc_" + file.uuid);
      await sleep(5000);
      props.onUploadComplete?.(event.detail.data, uuids);
      setUploaderState({
        status: "completed",
        files: event.detail.data,
        uuids,
      });
    };

    const uploadFail = (e: any) => {
      console.log("Upload has failed");
      console.log(e);
    };

    const validationError = (e: any) => {
      console.log("Validation error");
      console.log(e);
    };

    const handleDataOutput = async (e: any) => {
      console.log("Data output");
    };

    window.addEventListener("LR_UPLOAD_START", onUploadStart);
    window.addEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
    window.addEventListener("LR_UPLOAD_FINISH", handleUploadFinish);
    window.addEventListener("LR_UPLOAD_ERROR", uploadFail);
    window.addEventListener("LR_VALIDATION_ERROR", validationError);
    window.addEventListener("LR_DATA_OUTPUT", handleDataOutput);

    return () => {
      console.log("Use effect cleanup called");
      window.removeEventListener("LR_UPLOAD_START", onUploadStart);
      window.removeEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
      window.removeEventListener("LR_UPLOAD_FINISH", handleUploadFinish);
      window.removeEventListener("LR_UPLOAD_ERROR", uploadFail);
      window.removeEventListener("LR_VALIDATION_ERROR", validationError);
      window.removeEventListener("LR_DATA_OUTPUT", handleDataOutput);
    };
  }, []);

  const navigate = useNavigate();
  const [params, setParams] = React.useState<
    SignedUploadParameters | "exceeded" | undefined
  >();

  let uploaderRef = React.useCallback(
    (ref: any) => {
      if (params === "exceeded") {
        return;
      }
      ref?.setUploadMetadata({
        token: params?.token,
      });
    },
    [params]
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

  const classNames = ["lr-wgt-common", st.uploaderCfg].join(" ");
  const hasParams = params !== undefined && params !== "exceeded";

  const colorMode = useColorModeValue(0, 1);

  return (
    <>
      {params === "exceeded" && (
        <Stack align={"center"} justify="center">
          <Heading fontSize={"4xl"}>Upload limit reached.</Heading>
          <Text fontWeight={"medium"} fontSize={"lg"}>
            Delete unused files or update your plan for additional storage
            space.
          </Text>
          <HStack pt="5">
            <Button
              colorScheme={"blue"}
              leftIcon={<FaArrowUp />}
              onClick={() => navigate(Paths.Subscription)}
            >
              Upgrade
            </Button>
            {props.onClose && (
              <Button onClick={props.onClose} leftIcon={<FiX />}>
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
            <Stack minHeight={"30vh"}>
              <Progress isAnimated hasStripe value={uploaderState.progress} />
            </Stack>
          )}
          {uploaderState.status === "initial" && (
            <Box display={"flex"} flexDir={"row"} minHeight={"30vh"}>
              <Suspense fallback={<Spinner />}>
                <lr-file-uploader-inline
                  css-src="https://unpkg.com/@uploadcare/blocks@0.16.0/web/file-uploader-inline.min.css"
                  class={classNames}
                  ctx-name="my-content"
                  style={{
                    "--cfg-multiple": `${props.allowMultiple ? 1 : 0}`,
                    "--cfg-confirm-upload": `${props.allowMultiple ? 1 : 0}`,
                    "--cfg-secure-signature": `"${params.signature}"`,
                    "--cfg-secure-expire": `${params.expire}`,
                    "--darkmode": `${colorMode}`,
                    flex: 1,
                  }}
                >
                  <lr-upload-ctx-provider
                    ctx-name="my-content"
                    ref={uploaderRef}
                  ></lr-upload-ctx-provider>
                </lr-file-uploader-inline>
              </Suspense>
            </Box>
          )}
        </>
      )}
    </>
  );
}
