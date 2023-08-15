import { ButtonProps, ModalProps, useDisclosure } from "@chakra-ui/react";
import React from "react";
import { actionStackStore } from "../utilities/ActionStack/action-stack.store";
import { DialogBox } from "./DialogBox";
import { ApiErrorType, getApiErrorMessage } from "../api/base";

interface ModalOptions {
  title: string;
  children: React.ReactNode;
  action: (close: () => void, setLoading: (loading: boolean) => void) => void;
  actionButtonText: string;
  actionButtonProps?: Partial<ButtonProps>;
  cancelButtonText?: string;
  cancelButtonProps?: Partial<ButtonProps>;
  modalProps?: Partial<ModalProps>;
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
    action: () => {},
    actionButtonText: "OK",
  });
}

function showError(title: string, error: ApiErrorType) {
  return showAlert(title, getApiErrorMessage(error));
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
      isOpen={disclosure.isOpen}
      modalProps={{ size: "2xl", ...props.modalProps }}
      okButtonAction={() => props.action(disclosure.onClose, setLoading)}
      okButtonProps={props.actionButtonProps}
      okButtonTitle={props.actionButtonText}
      onClose={disclosure.onClose}
      onCloseComplete={() => actionStackStore.removeItem(props.id)}
      shouldRemoveClose
      title={props.title}
    >
      {props.children}
    </DialogBox>
  );
}
