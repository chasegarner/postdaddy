import React from "react";

import {
  Box,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
} from "@chakra-ui/react";
import {
  getContentUploadUrlParameters,
  SignedUploadParameters,
} from "../../api/content";
import * as LR from "@uploadcare/blocks";
import "@uploadcare/blocks/web/lr-basic.min.css";
import st from "./Uploader.module.css";

LR.registerBlocks(LR);

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function Uploader(props: Props) {
  let dataOutputRef = React.useRef<any>();
  const [params, setParams] = React.useState<
    SignedUploadParameters | undefined
  >();
  const [files, setFiles] = React.useState<any[]>([]);

  let uploaderRef = React.useCallback(
    (ref: any) => {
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
      setParams(response.params);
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

  return (
    <>
      <Modal size="4xl" isOpen={props.isOpen} onClose={props.onClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Modal Title</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            {params && (
              <Box display={"flex"} flexDir={"row"} minHeight={"30vh"}>
                <lr-file-uploader-inline
                  css-src="https://unpkg.com/@uploadcare/blocks@0.14.3/web/file-uploader-inline.min.css"
                  class={classNames}
                  style={{
                    "--cfg-secure-signature": `"${params.signature}"`,
                    "--cfg-secure-expire": `${params.expire}`,
                    flex: 1,
                  }}
                >
                  <lr-upload-ctx-provider
                    ctx-name="uploader"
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
