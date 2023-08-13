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
      closeOnEsc={allowClose}
      closeOnOverlayClick={allowClose}
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size="4xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">Upload Files</ModalHeader>
        {allowClose && <ModalCloseButton />}
        <ModalBody>
          <Uploader
            allowMultiple
            completedView={(files, uuids) => (
              <FileUploadReportView files={files} uuids={uuids} />
            )}
            onClose={props.onClose}
            onUploadComplete={(_files, uuids) => {
              setUploaderStatus("completed");
              props.onUploadComplete?.(uuids);
            }}
            onUploadProgress={(progress) => {
              props.onUploadProgress?.(progress);
            }}
            onUploadStart={() => {
              setUploaderStatus("uploading");
              props.onUploadStart?.();
            }}
          />
        </ModalBody>

        <ModalFooter />
      </ModalContent>
    </Modal>
  );
}
