import {
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
} from "@chakra-ui/react";
import React from "react";
import { ContentFile } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import { FileTagSelectionMultiSelect } from "./components/FileTagSelectionMultiSelect";
import { truncateStringWithEllipsis } from "../../utilities/string";

interface OwnEditFileTagsModalProps {
  file: ContentFile;
  allTags?: string[];
  onAddTag?: (file: ContentFile, tag: string) => void;
  onDeleteTag?: (file: ContentFile, tag: string) => void;
}

type EditFileTagsModalProps = ManagableDialogProps & OwnEditFileTagsModalProps;

export function EditFileTagsModal(props: EditFileTagsModalProps) {
  const {
    file,
    allTags,
    onAddTag,
    onDeleteTag,
    isOpen,
    onClose,
    onCloseComplete,
  } = props;

  const initialFocusRef = React.useRef<any>();

  return (
    <Modal
      initialFocusRef={initialFocusRef}
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      size="xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">
          Tags for {truncateStringWithEllipsis(file.filename, 30)}
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack>
            <FileTagSelectionMultiSelect
              allTags={allTags ?? []}
              file={file}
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
