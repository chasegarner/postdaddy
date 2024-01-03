import { ButtonProps, ModalProps, useDisclosure } from "@chakra-ui/react";
import React from "react";
import { actionStackStore } from "../utilities/ActionStack/action-stack.store";
import { DialogBox, DialogBoxButton } from "./DialogBox";
import { ApplicationContext } from "../api/context";
import { TypedApiErrorType, getTypedApiErrorMessage } from "../api/error";

interface ModalOptions {
  title: string;
  children: React.ReactNode;
  action: (close: () => void, setLoading: (loading: boolean) => void) => void;
  actionButtonText: string;
  actionButtonProps?: Partial<ButtonProps>;
  cancelButtonText?: string;
  cancelButtonProps?: Partial<ButtonProps>;
  tertiaryButton?: DialogBoxButton;
  isCentered?: boolean;
  modalProps?: Partial<ModalProps>;
  shouldRemoveCancel?: boolean;
}

interface Props extends ModalOptions {
  id: number;
}

export const useActionModal = () => ({
  showModal,
  pushModal,
  showAlert,
  showError,
});

function showModal(options: ModalOptions) {
  const thisKey = actionStackStore.getNextKey();
  const modal = (
    <ManagedDialog {...options} id={thisKey} key={thisKey}>
      {options.children}
    </ManagedDialog>
  );
  actionStackStore.push({
    element: modal,
    id: thisKey,
  });
}

function showAlert(title: string, message: string) {
  return showModal({
    title,
    children: message,
    action: (onClose) => onClose(),
    actionButtonText: "OK",
    isCentered: true,
    shouldRemoveCancel: true,
  });
}

function showError(
  title: string,
  error: TypedApiErrorType,
  applicationContext: ApplicationContext,
) {
  return showAlert(title, getTypedApiErrorMessage(applicationContext, error));
}

function pushModal<OwnProps>(
  modal: (props: ManagableDialogProps & OwnProps) => JSX.Element,
  ownProps: OwnProps,
) {
  const thisKey = actionStackStore.getNextKey();
  actionStackStore.push({
    element: (
      <ManagedDialogShim id={thisKey} key={thisKey}>
        {(managed) => {
          const managedProps: ManagableDialogProps = {
            isOpen: managed.isOpen,
            onClose: managed.onClose,
            onCloseComplete: managed.onCloseComplete,
          };
          return modal({
            ...managedProps,
            ...ownProps,
          });
        }}
      </ManagedDialogShim>
    ),
    id: thisKey,
  });
}

export interface ManagableDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCloseComplete: () => void;
}

interface ManagedDialogShimProps {
  id: number;
  children: (state: ManagableDialogProps) => JSX.Element;
}

export function ManagedDialogShim(props: ManagedDialogShimProps) {
  const disclosure = useDisclosure();

  React.useEffect(() => {
    disclosure.onOpen();
  }, []);

  return props.children({
    isOpen: disclosure.isOpen,
    onClose: disclosure.onClose,
    onCloseComplete: () => actionStackStore.removeItem(props.id),
  });
}

export function ManagedDialog(props: Props) {
  const disclosure = useDisclosure();
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    disclosure.onOpen();
  }, []);

  return (
    <DialogBox
      awaiting={loading}
      cancelButtonProps={props.cancelButtonProps}
      cancelButtonTitle={props.cancelButtonText}
      isCentered={props.isCentered}
      isOpen={disclosure.isOpen}
      modalProps={{ size: "2xl", ...props.modalProps }}
      okButtonAction={() => props.action(disclosure.onClose, setLoading)}
      okButtonProps={props.actionButtonProps}
      okButtonTitle={props.actionButtonText}
      onClose={disclosure.onClose}
      onCloseComplete={() => actionStackStore.removeItem(props.id)}
      shouldRemoveCancel={props.shouldRemoveCancel}
      tertiaryButton={props.tertiaryButton}
      shouldRemoveClose
      title={props.title}
    >
      {props.children}
    </DialogBox>
  );
}
