import { ButtonProps } from "@chakra-ui/react";
import React from "react";
import DialogBox from "./DialogBox";

export interface AlertProps {
  title: string;
  message: string;
  isVisible: boolean;
  onClose: () => void;
  colorScheme?: ButtonProps["colorScheme"];
}

export function Alert(props: AlertProps) {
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
