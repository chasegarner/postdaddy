import { SelectProps, useToast } from "@chakra-ui/react";
import React from "react";
import {
  ContentClassification,
  ContentFile,
  updateContentClassification,
} from "../../../api/content";
import { showApiError } from "../../../context/NotificationContext";
import { FileContentClassificationSelect } from "./FileContentClassificationSelect";

interface Props {
  file: ContentFile;
  updateFile: (file: ContentFile) => void;
  size?: SelectProps["size"];
}

export function FileContentClassificationInlineSelect(props: Props) {
  const { file, updateFile, size } = props;
  const toast = useToast();

  const [loading, setLoading] = React.useState(false);
  const [visibleClassification, setVisibleClassification] =
    React.useState<ContentClassification>(file.classification);

  React.useEffect(() => {
    setVisibleClassification(file.classification);
  }, [file]);

  const onUpdate = async (newClassification: ContentClassification) => {
    setLoading(true);
    setVisibleClassification(newClassification);

    const [success, response] = await updateContentClassification(
      file.id,
      newClassification,
    );

    if (!success) {
      showApiError(toast, "Failed to update file classification", response);
      setVisibleClassification(file.classification);
    } else {
      updateFile(response.file);
    }

    setLoading(false);
  };

  return (
    <FileContentClassificationSelect
      value={visibleClassification}
      size={size ?? "sm"}
      borderRadius={"md"}
      isReadOnly={loading}
      onChange={async (classification) => {
        await onUpdate(classification);
      }}
    />
  );
}
