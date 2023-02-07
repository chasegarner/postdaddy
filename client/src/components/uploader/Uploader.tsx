import React from "react";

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
  Stack,
  Text,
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

export function Uploader(props: Props) {
  const [uploadInProgress, setUploadInProgress] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);

  const startUpload = (e: any) => {
    setUploadInProgress(true);
    setUploadProgress(0);
  };

  const handleUploadProgress = (e: any) => {
    const event: LrUploadProgressEvent = e;
    setUploadProgress(event.detail.data);
  };

  const uploadFinish = async (e: any) => {
    await sleep(5000);
    props.onUploadComplete();
    setUploadInProgress(false);
    props.onClose();
  };

  const uploadFail = (e: any) => {
    console.log("Upload has failed");
    console.log(e);
    setUploadInProgress(false);
  };

  const validationError = (e: any) => {
    console.log("Validation error");
    console.log(e);
  };

  const dataOutput = (e: any) => {
    // setUploadInProgress(false)
  };

  React.useEffect(() => {
    window.addEventListener("LR_UPLOAD_START", startUpload);
    window.addEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
    window.addEventListener("LR_UPLOAD_FINISH", uploadFinish);
    window.addEventListener("LR_UPLOAD_ERROR", uploadFail);
    window.addEventListener("LR_VALIDATION_ERROR", validationError);
    window.addEventListener("LR_DATA_OUTPUT", dataOutput);

    return () => {
      window.removeEventListener("LR_UPLOAD_START", startUpload);
      window.removeEventListener("LR_UPLOAD_PROGRESS", handleUploadProgress);
      window.removeEventListener("LR_UPLOAD_FINISH", uploadFinish);
      window.removeEventListener("LR_UPLOAD_ERROR", uploadFail);
      window.removeEventListener("LR_VALIDATION_ERROR", validationError);
      window.removeEventListener("LR_DATA_OUTPUT", dataOutput);
    };
  });

  const navigate = useNavigate();
  let dataOutputRef = React.useRef<any>();
  const [params, setParams] = React.useState<
    SignedUploadParameters | "exceeded" | undefined
  >();
  const [files, setFiles] = React.useState<any[]>([]);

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

  const handleUploaderEvent = React.useCallback((e: any) => {
    const { data } = e.detail;
    setFiles(data);
  }, []);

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

  React.useEffect(() => {
    let el = dataOutputRef.current;

    if (el === undefined) {
      return;
    }

    el.addEventListener("lr-data-output", handleUploaderEvent);
    return () => {
      el.removeEventListener("lr-data-output", handleUploaderEvent);
    };
  }, [handleUploaderEvent]);

  const classNames = ["lr-wgt-common", st.uploaderCfg].join(" ");
  const hasParams = params !== undefined && params !== "exceeded";

  return (
    <>
      <Modal
        size="4xl"
        isOpen={props.isOpen}
        onClose={props.onClose}
        closeOnEsc={!uploadInProgress}
        closeOnOverlayClick={!uploadInProgress}
      >
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Upload Files</ModalHeader>
          {!uploadInProgress && <ModalCloseButton />}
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
                  <Button onClick={props.onClose} leftIcon={<FiX />}>
                    Close
                  </Button>
                </HStack>
              </Stack>
            )}
            {hasParams && (
              <>
                {uploadInProgress && (
                  <Stack>
                    <Progress hasStripe value={uploadProgress} />
                  </Stack>
                )}
                {!uploadInProgress && (
                  <Box display={"flex"} flexDir={"row"} minHeight={"30vh"}>
                    <lr-file-uploader-inline
                      css-src="https://unpkg.com/@uploadcare/blocks@0.16.0/web/file-uploader-inline.min.css"
                      class={classNames}
                      ctx-name="my-content"
                      style={{
                        "--cfg-secure-signature": `"${params.signature}"`,
                        "--cfg-secure-expire": `${params.expire}`,
                        flex: 1,
                      }}
                    >
                      <lr-upload-ctx-provider
                        ctx-name="my-content"
                        ref={uploaderRef}
                      ></lr-upload-ctx-provider>
                    </lr-file-uploader-inline>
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
