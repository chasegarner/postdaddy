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
  isCentered?: boolean;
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
      closeOnEsc={props.awaiting !== true}
      closeOnOverlayClick={
        props.shouldRemoveClose !== true && props.awaiting !== true
      }
      isCentered={props.isCentered}
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size="xl"
      trapFocus={props.trapFocus ?? true}
      {...props.modalProps}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">{props.title}</ModalHeader>
        {!props.shouldRemoveClose && props.awaiting !== true && (
          <ModalCloseButton {...props.closeButtonProps} />
        )}
        <ModalBody>{props.children}</ModalBody>
        <ModalFooter>
          <ButtonGroup spacing={3}>
            {!props.shouldRemoveCancel && (
              <Button
                isDisabled={props.awaiting}
                onClick={props.cancelButtonAction ?? props.onClose}
                size={isDesktop ? "md" : "sm"}
                variant="outline"
                {...props.cancelButtonProps}
              >
                {props.cancelButtonTitle ?? "Cancel"}
              </Button>
            )}
            <Button
              colorScheme="blue"
              isLoading={props.awaiting}
              loadingText={okButtonText}
              onClick={props.okButtonAction ?? props.onClose}
              size={isDesktop ? "md" : "sm"}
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
