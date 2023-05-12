import { Select, useToast } from "@chakra-ui/react";
import React from "react";
import {
  ContentClassification,
  ContentFile,
  updateContentClassification,
} from "../../../api/content";
import { showApiError } from "../../../context/NotificationContext";

interface Props {
  file: ContentFile;
  updateFile: (file: ContentFile) => void;
}

export function FileContentClassificationSelect(props: Props) {
  const { file, updateFile } = props;
  const toast = useToast();

  const [loading, setLoading] = React.useState(false);
  const [visibleClassification, setVisibleClassification] =
    React.useState<ContentClassification>(file.classification);

  React.useEffect(() => {
    console.log("File updated...");
    setVisibleClassification(file.classification);
  }, [file]);

  const onUpdate = async (newClassification: ContentClassification) => {
    setLoading(true);
    setVisibleClassification(newClassification);

    const [success, response] = await updateContentClassification(
      file.id,
      newClassification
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
    <Select
      value={visibleClassification}
      size={"sm"}
      isReadOnly={loading}
      onChange={async (e) => {
        await onUpdate(e.target.value as ContentClassification);
      }}
    >
      <option value={"sfw" satisfies ContentClassification}>
        Not Sensitive (SFW)
      </option>
      <option value={"nsfw" satisfies ContentClassification}>
        Non-Adult NSFW
      </option>
      <option value={"adult" satisfies ContentClassification}>
        Adult NSFW
      </option>
    </Select>
  );
}
