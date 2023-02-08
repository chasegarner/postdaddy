import React, { Suspense } from "react";

import {
  Box,
  Button,
  Heading,
  HStack,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Progress,
  Spinner,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import {
  getContentUploadUrlParameters,
  getUploadStatus,
  GetUploadStatusResponse,
  SignedUploadParameters,
} from "../../api/content";
import * as LR from "@uploadcare/blocks";
import st from "./Uploader.module.css";
import { Paths } from "../../routes";
import { useNavigate } from "react-router-dom";
import { FaArrowUp } from "react-icons/fa";
import { FiX } from "react-icons/fi";
import { sleep } from "../../utils";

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

interface LrUploadedFile {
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
  isOpen: boolean;
  onClose: () => void;
  onUploadComplete: () => void;
}

interface InitialUploaderState {
  status: "initial";
}

interface UploadingUploaderState {
  status: "uploading";
  progress: number;
}

interface CompletedUploaderState {
  status: "completed";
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

  function onClose() {
    props.onClose();
    setUploaderState({ status: "initial" });
  }

  React.useEffect(() => {
    console.log("Use effect called");

    const onUploadStart = (e: any) => {
      console.log("Upload has started");
      setUploaderState({ status: "uploading", progress: 0 });
    };

    const handleUploadProgress = (e: any) => {
      console.log("Upload progress");
      const event: LrUploadProgressEvent = e;
      if (event.detail.data === 0) {
        return;
      }
      setUploaderState({ status: "uploading", progress: event.detail.data });
    };

    const handleUploadFinish = async (e: any) => {
      console.log("Upload has finished");
      const event: LrDataOutputEvent = e;
      const uuids = event.detail.data.map((file) => "uc_" + file.uuid);
      await sleep(5000);
      props.onUploadComplete();
      setUploaderState({ status: "completed", uuids });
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
  const allowClose = uploaderState.status !== "uploading";

  const colorMode = useColorModeValue(0, 1);

  return (
    <>
      <Modal
        size="4xl"
        isOpen={props.isOpen}
        onClose={onClose}
        closeOnEsc={allowClose}
        closeOnOverlayClick={allowClose}
      >
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Upload Files</ModalHeader>
          {allowClose && <ModalCloseButton />}
          <ModalBody>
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
                  <Button onClick={onClose} leftIcon={<FiX />}>
                    Close
                  </Button>
                </HStack>
              </Stack>
            )}
            {hasParams && (
              <>
                {uploaderState.status === "completed" && (
                  <UploadStatusView ids={uploaderState.uuids} />
                )}
                {uploaderState.status === "uploading" && (
                  <Stack minHeight={"30vh"}>
                    <Progress
                      isAnimated
                      hasStripe
                      value={uploaderState.progress}
                    />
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
          </ModalBody>

          <ModalFooter></ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

interface UploadStatusViewProps {
  ids: string[];
}

function UploadStatusView(props: UploadStatusViewProps) {
  const [codes, setCodes] = React.useState<
    GetUploadStatusResponse | "error" | undefined
  >(undefined);

  React.useEffect(() => {
    getStatusForUploads();
  }, []);

  async function getStatusForUploads() {
    const [success, response] = await getUploadStatus(props.ids);

    if (success) {
      setCodes(response);
    } else {
      setCodes("error");
    }
  }

  return (
    <Stack>
      {codes === undefined && <Spinner />}
      {codes === "error" && (
        <Text>There was an error fetching the status of your uploads.</Text>
      )}
      {codes !== undefined &&
        codes !== "error" &&
        codes.items.map((item) => {
          return (
            <Text key={item.id}>
              Upload {item.id} is {item.code}
            </Text>
          );
        })}
    </Stack>
  );
}
