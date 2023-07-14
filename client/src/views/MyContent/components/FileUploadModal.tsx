import {
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
} from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import {
  Uploader,
  UploaderStatus,
} from "../../../components/uploader/Uploader";
import { FileUploadReportView } from "./FileUploadReportView";

interface OwnProps {
  onUploadStart?: () => void;
  onUploadProgress?: (progress: number) => void;
  onUploadComplete?: (uuids: string[]) => void;
}

type Props = ManagableDialogProps & OwnProps;

export function FileUploadModal(props: Props) {
  const [uploaderStatus, setUploaderStatus] =
    React.useState<UploaderStatus>("initial");

  const allowClose = uploaderStatus !== "uploading";

  return (
    <Modal
      size="4xl"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      closeOnEsc={allowClose}
      closeOnOverlayClick={allowClose}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect={"none"}>Upload Files</ModalHeader>
        {allowClose && <ModalCloseButton />}
        <ModalBody>
          <Uploader
            allowMultiple={true}
            completedView={(files, uuids) => {
              return <FileUploadReportView files={files} uuids={uuids} />;
            }}
            onUploadStart={() => {
              setUploaderStatus("uploading");
              props.onUploadStart?.();
            }}
            onUploadProgress={(progress) => {
              props.onUploadProgress?.(progress);
            }}
            onUploadComplete={(_files, uuids) => {
              setUploaderStatus("completed");
              props.onUploadComplete?.(uuids);
            }}
            onClose={props.onClose}
          />
        </ModalBody>

        <ModalFooter></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
