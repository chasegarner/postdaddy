import { useState, useEffect, useRef } from "react";

interface EditableProps {
  initialValue?: string;
  onChange?: (value: string) => void;
  onBlur?: (value: string) => void;
  onBeginEditing?: () => void;
  onSubmit?: (value: string) => void;
  onCancelEditing?: () => void;
}

export const useEditable = (props: EditableProps) => {
  const {
    initialValue,
    onChange,
    onBlur,
    onBeginEditing,
    onSubmit,
    onCancelEditing,
  } = props;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initialValue ?? "");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setValue(initialValue ?? "");
  }, [initialValue]);

  useEffect(() => {
    if (editing) {
      const length = inputRef.current?.value?.length ?? 0;
      inputRef.current?.setSelectionRange?.(length, length);
      inputRef.current?.focus?.();
    }
  }, [editing]);

  const startEditing = () => {
    setEditing(true);
    onBeginEditing?.();
  };

  const resetEditor = () => {
    setEditing(false);
    onCancelEditing?.();
    setValue(initialValue ?? "");
  };

  const acceptChanges = () => {
    onSubmit?.(value);
    resetEditor();
  };

  const handleBlur = () => {
    if (
      value === initialValue ||
      (initialValue === undefined && value === "")
    ) {
      resetEditor();
    } else {
      onBlur?.(value);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    setValue(newValue);
    onChange?.(newValue);
  };

  return {
    editing,
    value,
    startEditing,
    resetEditor,
    acceptChanges,
    handleBlur,
    handleChange,
    inputRef,
  };
};
