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

LR.registerBlocks(LR);

interface Props {
  expire: number;
  signature: string;
}

export function Uploader(props: Props) {
  const { isOpen, onOpen, onClose } = useDisclosure();
  let dataOutputRef = React.useRef<any>();
  const [files, setFiles] = React.useState<any[]>([]);
  const handleUploaderEvent = React.useCallback((e: any) => {
    const { data } = e.detail;
    setFiles(data);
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
      <Button onClick={() => onOpen()}>Open Modal</Button>
      <Modal size="4xl" isOpen={isOpen} onClose={onClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Modal Title</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <lr-file-uploader-inline
              class={classNames}
              style={{
                "--cfg-secure-signature": `"${props.signature}"`,
                "--cfg-secure-expire": `${props.expire}`,
              }}
            ></lr-file-uploader-inline>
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
