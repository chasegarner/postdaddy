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
import { PDEditable } from "../../../components/PDEditable";
import { showApiError } from "../../../context/NotificationContext";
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

    const [success, response] = await updateContentComment(file.id, value);

    if (success) {
      updateFile(response.file);
    } else {
      showApiError(toast, "Failed to update comment", response);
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
      flex={1}
      direction={editable.editing ? "column" : "row"}
      align={editable.editing ? "flex-start" : "center"}
    >
      <PDEditable
        editable={editable}
        size={size ?? "sm"}
        placeholder="(none)"
        placeholderColor="gray.500"
        textareaProps={{ maxLength: 255 }}
      />
      {editable.editing && (
        <ButtonGroup size={size ?? "sm"}>
          <Button onClick={editable.resetEditor}>Cancel</Button>
          <Button onClick={editable.acceptChanges} colorScheme="blue">
            Save
          </Button>
        </ButtonGroup>
      )}
      {!editable.editing && !editable.isDisabled && (
        <IconButton
          aria-label={`Add a comment to ${file.filename}`}
          icon={<FaRegEdit />}
          variant={"ghost"}
          color={"gray.400"}
          onClick={editable.startEditing}
          size={size ?? "sm"}
        />
      )}
      {!editable.editing && editable.isDisabled && <Spinner size="sm" />}
    </Stack>
  );
}
