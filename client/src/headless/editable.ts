import { useState, useEffect, useRef } from "react";

interface EditableProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: (value: string) => void;
  onBeginEditing?: () => void;
  onSubmit?: (value: string) => void;
  onCancelEditing?: () => void;
  isDisabled?: boolean;
}

export const useEditable = (props: EditableProps) => {
  const {
    value,
    onChange,
    onBlur,
    onBeginEditing,
    onSubmit,
    onCancelEditing,
    isDisabled,
  } = props;
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) {
      const length = inputRef.current?.value?.length ?? 0;
      inputRef.current?.setSelectionRange?.(length, length);
      inputRef.current?.focus?.();
    }
  }, [editing]);

  const startEditing = () => {
    if (isDisabled) {
      return;
    }
    setEditing(true);
    onBeginEditing?.();
  };

  const resetEditor = () => {
    setEditing(false);
    onCancelEditing?.();
  };

  const acceptChanges = () => {
    setEditing(false);
    onSubmit?.(value);
  };

  const handleBlur = () => {
    onBlur?.(value);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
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
    isDisabled,
  };
};
