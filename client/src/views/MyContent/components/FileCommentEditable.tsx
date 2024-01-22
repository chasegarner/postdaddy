import React from "react";
import { ContentFile, updateContentComment } from "../../../api/content";
import { useEditable } from "../../../headless/editable";
import {
  Button,
  ButtonGroup,
  IconButton,
  Spinner,
  Stack,
  TextareaProps,
  useToast,
} from "@chakra-ui/react";
import { PdEditable } from "../../../components/Editable";
import { showErrorNotification } from "../../../context/NotificationContext";
import { FaRegEdit } from "react-icons/fa";

interface Props {
  file: ContentFile;
  updateFile: (file: ContentFile) => void;
  size?: TextareaProps["size"];
}

export function FileCommentEditable(props: Props) {
  const { file, updateFile, size } = props;
  const toast = useToast();

  const [value, setValue] = React.useState(file.comment);
  const [submitting, setSubmitting] = React.useState(false);

  const onSubmit = async (value: string) => {
    setSubmitting(true);

    const [success, response] = await updateContentComment(
      file.id,
      value.trim(),
    );

    if (success) {
      updateFile(response.file);
    } else {
      showErrorNotification(toast, "Failed to update comment", response);
    }

    setSubmitting(false);
  };

  const onChange = (value: string) => {
    setValue(value);
  };

  const onBlur = (value: string) => {
    if (value === file.comment) {
      editable.resetEditor();
    }
  };

  const editable = useEditable({
    value,
    onSubmit,
    onChange,
    onBlur,
    isDisabled: submitting,
  });

  React.useEffect(() => {
    setValue(file.comment);
    editable.resetEditor();
  }, [file]);

  return (
    <Stack
      align={editable.editing ? "flex-start" : "center"}
      direction={editable.editing ? "column" : "row"}
      flex={1}
    >
      <PdEditable
        editable={editable}
        placeholder="(none)"
        placeholderColor="gray.500"
        size={size ?? "sm"}
        textareaProps={{ maxLength: 255 }}
      />
      {editable.editing && (
        <ButtonGroup size={size ?? "sm"}>
          <Button onClick={editable.resetEditor}>Cancel</Button>
          <Button colorScheme="blue" onClick={editable.acceptChanges}>
            Save
          </Button>
        </ButtonGroup>
      )}
      {!editable.editing && !editable.isDisabled && (
        <IconButton
          aria-label={`Add a comment to ${file.filename}`}
          color="gray.400"
          icon={<FaRegEdit />}
          onClick={editable.startEditing}
          size={size ?? "sm"}
          variant="ghost"
        />
      )}
      {!editable.editing && editable.isDisabled && <Spinner size="sm" />}
    </Stack>
  );
}
