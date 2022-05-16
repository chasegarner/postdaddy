import { CheckIcon, CloseIcon, EditIcon } from "@chakra-ui/icons";
import {
  ButtonGroup,
  Editable,
  EditableInput,
  EditablePreview,
  Flex,
  HStack,
  IconButton,
  Input,
  InputProps,
  useEditableControls,
} from "@chakra-ui/react";
import React from "react";

interface Props {
  type: InputProps["type"];
  value: string;
  onSubmit: (updatedValue: string) => Promise<void>;
}

export function EditableField(props: Props) {
  const [fieldValue, setFieldValue] = React.useState(props.value);
  const [loading, setLoading] = React.useState(false);

  function EditableControls() {
    const {
      isEditing,
      getSubmitButtonProps,
      getCancelButtonProps,
      getEditButtonProps,
    } = useEditableControls();

    return isEditing || loading ? (
      <ButtonGroup size="sm">
        <IconButton
          aria-label="submit change"
          icon={<CheckIcon />}
          isLoading={loading}
          {...getSubmitButtonProps()}
        />
        <IconButton
          aria-label="cancel edit"
          icon={<CloseIcon />}
          isDisabled={loading}
          {...getCancelButtonProps()}
        />
      </ButtonGroup>
    ) : (
      <IconButton
        aria-label="edit field"
        size="sm"
        icon={<EditIcon />}
        {...getEditButtonProps()}
      />
    );
  }

  return (
    <Editable
      defaultValue={props.value}
      value={fieldValue}
      isPreviewFocusable={false}
      onSubmit={async (updatedValue) => {
        setLoading(true);
        await props.onSubmit(updatedValue);
        setLoading(false);
      }}
      submitOnBlur={false}
    >
      <HStack justify={"space-between"} align="center">
        <EditablePreview />
        <Input
          type={props.type}
          onChange={(e) => setFieldValue(e.target.value)}
          as={EditableInput}
        />
        <EditableControls />
      </HStack>
    </Editable>
  );
}
