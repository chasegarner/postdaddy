import React from "react";

import * as LR from "@uploadcare/blocks";
import "@uploadcare/blocks/web/lr-basic.min.css";
import st from "./Uploader.module.css";
import {
  Button,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  useDisclosure,
} from "@chakra-ui/react";
import {
  getContentUploadUrlParameters,
  SignedUploadParameters,
} from "../../api/content";

LR.registerBlocks(LR);

interface Props {}

export function Uploader(props: Props) {
  const { isOpen, onOpen, onClose } = useDisclosure();
  let uploaderRef = React.useRef<any>();
  let dataOutputRef = React.useRef<any>();
  const [params, setParams] = React.useState<
    SignedUploadParameters | undefined
  >();
  const [files, setFiles] = React.useState<any[]>([]);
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
    console.log("Setting metadata");
    console.log(params);

    const innerRef = uploaderRef.current;

    if (!innerRef) {
      console.log("Ref not set");
      return;
    }

    uploaderRef.current?.setUploadMetadata({
      token: params?.token,
    });
  }, [params]);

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
      <Button onClick={() => onOpen()}>Open Modal</Button>
      <Modal size="4xl" isOpen={isOpen} onClose={onClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Modal Title</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            {params && (
              <lr-file-uploader-inline
                ref={uploaderRef}
                class={classNames}
                style={{
                  "--cfg-secure-signature": `"${params.signature}"`,
                  "--cfg-secure-expire": `${params.expire}`,
                }}
              ></lr-file-uploader-inline>
            )}
          </ModalBody>

          <ModalFooter></ModalFooter>
        </ModalContent>
      </Modal>
      <div className={st.wrapper}>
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
      </div>
    </>
  );
}
