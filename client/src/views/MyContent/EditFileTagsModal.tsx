import {
  Input,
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
import React from "react";
import { ContentFile } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import { FileTagSelectionMultiSelect } from "./components/FileTagSelectionMultiSelect";

interface OwnEditFileTagsModalProps {
  targetFile: ContentFile;
  allTags: string[] | undefined;
}

type EditFileTagsModalProps = ManagableDialogProps & OwnEditFileTagsModalProps;

export function EditFileTagsModal(props: EditFileTagsModalProps) {
  const initialFocusRef = React.useRef<any>();

  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size={"xl"}
      initialFocusRef={initialFocusRef}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Tags for {props.targetFile.filename}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack>
            <FileTagSelectionMultiSelect allTags={props.allTags ?? []} />
          </Stack>
        </ModalBody>
      </ModalContent>
      <ModalFooter />
    </Modal>
  );
}
