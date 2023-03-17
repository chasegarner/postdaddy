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
import { ContentFile, ContentTag } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import { TagSelectionComboBox } from "./TagSelectionComboBox";

interface OwnEditFileTagsModalProps {
  targetFile: ContentFile;
  allTags: ContentTag[] | undefined;
  createTag: (name: string) => Promise<boolean>;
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
            <TagSelectionComboBox
              allTags={props.allTags ?? []}
              createTag={props.createTag}
            />
          </Stack>
        </ModalBody>
      </ModalContent>
      <ModalFooter />
    </Modal>
  );
}
