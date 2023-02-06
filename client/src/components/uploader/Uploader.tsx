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

LR.registerBlocks(LR);

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function Uploader(props: Props) {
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
      <Modal size="4xl" isOpen={props.isOpen} onClose={props.onClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Upload Files</ModalHeader>
          <ModalCloseButton />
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
          </ModalBody>

          <ModalFooter></ModalFooter>
        </ModalContent>
      </Modal>
      {/* <div className={st.wrapper}>
        <lr-data-output
          ref={dataOutputRef}
          use-event
          class={classNames}
          onEvent={handleUploaderEvent}
        ></lr-data-output>

        <div className={st.output}>
          {files.map((file) => (
            <img
              key={file.uuid}
              src={`https://ucarecdn.com/${file.uuid}/-/preview/-/scale_crop/400x400/`}
              width="200"
              alt="Preview"
            />
          ))}
        </div>
      </div> */}
    </>
  );
}
