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
import { ContentFile, Tag } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import { TagSelectionComboBox } from "./TagSelectionComboBox";

interface OwnEditFileTagsModalProps {
  targetFile: ContentFile;
  allTags: Tag[] | undefined;
  createTag: (name: string) => Promise<boolean>;
}

type EditFileTagsModalProps = ManagableDialogProps & OwnEditFileTagsModalProps;

export function EditFileTagsModal(props: EditFileTagsModalProps) {
  const initialFocusRef = React.useRef<any>();

  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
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
