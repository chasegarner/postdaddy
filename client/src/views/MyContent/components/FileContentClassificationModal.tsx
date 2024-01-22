import { Stack, useToast } from "@chakra-ui/react";
import React from "react";
import {
  ContentClassification,
  ContentFile,
  updateContentClassification,
} from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import DialogBox from "../../../components/DialogBox";
import { FileContentClassificationSelect } from "./FileContentClassificationSelect";
import { showErrorNotification } from "../../../context/NotificationContext";
import { truncateStringWithEllipsis } from "../../../utilities/string";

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

    if (success) {
      updateFile(response.file);
      onClose();
    } else {
      showErrorNotification(
        toast,
        "Failed to update file classification",
        response,
      );
    }

    setLoading(false);
  };

  return (
    <DialogBox
      awaiting={loading}
      isOpen={isOpen}
      modalProps={{ initialFocusRef }}
      okButtonAction={onUpdate}
      okButtonTitle="Update Classification"
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      title={`Update Classification for ${truncateStringWithEllipsis(
        file.filename,
        24,
      )}`}
    >
      <Stack>
        <FileContentClassificationSelect
          isReadOnly={loading}
          onChange={(classification) =>
            setVisibleClassification(classification)
          }
          value={visibleClassification}
        />
      </Stack>
    </DialogBox>
  );
}
