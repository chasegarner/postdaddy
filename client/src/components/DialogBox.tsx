import {
  Button,
  ButtonProps,
  CloseButtonProps,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  ModalProps,
} from "@chakra-ui/react";
import React from "react";

interface Props {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  okButtonTitle?: string;
  okButtonAction?: () => void;
  okButtonProps?: Partial<ButtonProps>;
  shouldRemoveCancel?: boolean;
  cancelButtonTitle?: string;
  cancelButtonAction?: () => void;
  cancelButtonProps?: Partial<ButtonProps>;
  children?: React.ReactNode;
  modalProps?: Partial<ModalProps>;
  shouldRemoveClose?: boolean;
  closeButtonProps?: Partial<CloseButtonProps>;
}

export function DialogBox(props: Props) {
  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      size={"xl"}
      {...props.modalProps}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>{props.title}</ModalHeader>
        {!props.shouldRemoveClose && (
          <ModalCloseButton {...props.closeButtonProps} />
        )}
        <ModalBody>{props.children}</ModalBody>
        <ModalFooter>
          <Button
            colorScheme="blue"
            mr={3}
            onClick={props.okButtonAction ?? props.onClose}
            {...props.okButtonProps}
          >
            {props.okButtonTitle ?? "OK"}
          </Button>
          {!props.shouldRemoveCancel && (
            <Button
              variant="ghost"
              onClick={props.cancelButtonAction ?? props.onClose}
              {...props.cancelButtonProps}
            >
              {props.cancelButtonTitle ?? "Cancel"}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export default DialogBox;
