import { ButtonProps } from "@chakra-ui/react";
import React from "react";
import DialogBox from "./DialogBox";

interface Props {
  title: string;
  message: string;
  isVisible: boolean;
  onClose: () => void;
  colorScheme?: ButtonProps["colorScheme"];
}

export function Alert(props: Props) {
  const colorScheme = props.colorScheme ?? "blue";
  return (
    <DialogBox
      isOpen={props.isVisible}
      onClose={props.onClose}
      title={props.title}
      okButtonProps={{ colorScheme }}
      shouldRemoveCancel={true}
      shouldRemoveClose={true}
    >
      {props.message}
    </DialogBox>
  );
}
