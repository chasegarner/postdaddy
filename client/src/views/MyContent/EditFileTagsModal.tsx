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
  file: ContentFile;
  allTags?: string[];
  popularTags?: string[];
  onAddTag?: (file: ContentFile, tag: string) => void;
  onDeleteTag?: (file: ContentFile, tag: string) => void;
}

type EditFileTagsModalProps = ManagableDialogProps & OwnEditFileTagsModalProps;

export function EditFileTagsModal(props: EditFileTagsModalProps) {
  const { file, allTags, popularTags, onAddTag, onDeleteTag } = props;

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
        <ModalHeader>Tags for {file.filename}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack>
            <FileTagSelectionMultiSelect
              file={file}
              allTags={allTags ?? []}
              popularTags={popularTags ?? []}
              onAddTag={onAddTag}
              onDeleteTag={onDeleteTag}
            />
          </Stack>
        </ModalBody>
      </ModalContent>
      <ModalFooter />
    </Modal>
  );
}
