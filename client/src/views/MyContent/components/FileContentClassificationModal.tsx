import { Stack, Text, useToast } from "@chakra-ui/react";
import React from "react";
import {
  ContentClassification,
  ContentFile,
  updateContentClassification,
} from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import { FileContentClassificationSelect } from "./FileContentClassificationSelect";
import { showApiError } from "../../../context/NotificationContext";
import { truncateStringWithEllipsis } from "../../../utils";

interface OwnProps {
  file: ContentFile;
  updateFile: (file: ContentFile) => void;
}

type Props = ManagableDialogProps & OwnProps;

export function FileContentClassificationModal(props: Props) {
  const { file, updateFile, isOpen, onClose, onCloseComplete } = props;
  const toast = useToast();
  const [loading, setLoading] = React.useState(false);
  const initialFocusRef = React.useRef<any>();

  const [visibleClassification, setVisibleClassification] =
    React.useState<ContentClassification>(file.classification);

  const onUpdate = async () => {
    setLoading(true);

    const [success, response] = await updateContentClassification(
      file.id,
      visibleClassification,
    );

    if (!success) {
      showApiError(toast, "Failed to update file classification", response);
    } else {
      updateFile(response.file);
      onClose();
    }

    setLoading(false);
  };

  return (
    <DialogBox
      title={`Update Classification for ${truncateStringWithEllipsis(
        file.filename,
        24,
      )}`}
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      okButtonTitle="Update Classification"
      okButtonAction={onUpdate}
      awaiting={loading}
      modalProps={{ initialFocusRef }}
    >
      <Stack>
        <FileContentClassificationSelect
          value={visibleClassification}
          onChange={(classification) =>
            setVisibleClassification(classification)
          }
          isReadOnly={loading}
        />
      </Stack>
    </DialogBox>
  );
}
