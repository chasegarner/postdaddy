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
  onChange: (updatedValue: string) => void;
  onSubmit: (updatedValue: string) => Promise<void>;
}

export function EditableField(props: Props) {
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
        {!loading && (
          <IconButton
            aria-label="cancel edit"
            icon={<CloseIcon />}
            isDisabled={loading}
            {...getCancelButtonProps()}
          />
        )}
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
      value={props.value}
      isPreviewFocusable={false}
      onChange={props.onChange}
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
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck="false"
          type={props.type}
          as={EditableInput}
        />
        <EditableControls />
      </HStack>
    </Editable>
  );
}
