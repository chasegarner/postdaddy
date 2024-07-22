import {
  IconButton,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
} from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "@/components/ActionDialog";
import {
  ContentManagerUploader,
  UploaderStatus,
} from "@/components/uploader/ContentManagerUploader";
import { FaRegQuestionCircle } from "react-icons/fa";
import { HelpPaths } from "@/routes";

interface OwnProps {
  onUploadStart?: () => void;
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
        <ModalHeader userSelect="none">
          Upload Files{" "}
          <IconButton
            variant={"link"}
            aria-label="Upload help"
            icon={<FaRegQuestionCircle />}
            size="sm"
            as={"a"}
            href={HelpPaths.ContentManagerSupportedMediaTypes}
            target="_blank"
          />
        </ModalHeader>
        {allowClose && <ModalCloseButton />}
        <ModalBody>
          <ContentManagerUploader
            allowMultiple
            onClose={props.onClose}
            onUploadComplete={(_files, uuids) => {
              setUploaderStatus("completed");
              props.onUploadComplete?.(uuids);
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
