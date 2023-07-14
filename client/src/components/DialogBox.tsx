import {
  Button,
  ButtonGroup,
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
import { useIsDesktop } from "../hooks/desktop";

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
  awaiting?: boolean;
  trapFocus?: boolean;
  onCloseComplete?: () => void;
}

export function DialogBox(props: Props) {
  const isDesktop = useIsDesktop();
  const okButtonText = props.okButtonTitle ?? "OK";
  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      size={"xl"}
      closeOnEsc={props.awaiting !== true}
      closeOnOverlayClick={
        props.shouldRemoveClose !== true && props.awaiting !== true
      }
      trapFocus={props.trapFocus ?? true}
      onCloseComplete={props.onCloseComplete}
      {...props.modalProps}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect={"none"}>{props.title}</ModalHeader>
        {!props.shouldRemoveClose && props.awaiting !== true && (
          <ModalCloseButton {...props.closeButtonProps} />
        )}
        <ModalBody>{props.children}</ModalBody>
        <ModalFooter>
          <ButtonGroup spacing={3}>
            {!props.shouldRemoveCancel && (
              <Button
                variant="outline"
                isDisabled={props.awaiting}
                size={isDesktop ? "md" : "sm"}
                onClick={props.cancelButtonAction ?? props.onClose}
                {...props.cancelButtonProps}
              >
                {props.cancelButtonTitle ?? "Cancel"}
              </Button>
            )}
            <Button
              colorScheme="blue"
              isLoading={props.awaiting}
              loadingText={okButtonText}
              size={isDesktop ? "md" : "sm"}
              onClick={props.okButtonAction ?? props.onClose}
              {...props.okButtonProps}
            >
              {okButtonText}
            </Button>
          </ButtonGroup>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export default DialogBox;
