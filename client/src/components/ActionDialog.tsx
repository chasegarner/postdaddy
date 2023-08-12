import { ButtonProps, ModalProps, useDisclosure } from "@chakra-ui/react";
import React from "react";
import { actionStackStore } from "../utilities/ActionStack/action-stack.store";
import { DialogBox } from "./DialogBox";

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

export const useActionModal = () => {
  function showModal(options: ModalOptions) {
    const thisKey = actionStackStore.getNextKey();
    const modal = (
      <ManagedDialog {...options} key={thisKey} id={thisKey}>
        {options.children}
      </ManagedDialog>
    );
    actionStackStore.push({
      element: modal,
      id: thisKey,
    });
  }

  function pushModal<OwnProps>(
    modal: (props: ManagableDialogProps & OwnProps) => JSX.Element,
    ownProps: OwnProps,
  ) {
    const thisKey = actionStackStore.getNextKey();
    actionStackStore.push({
      element: (
        <ManagedDialogShim key={thisKey} id={thisKey}>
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

  return {
    showModal,
    pushModal,
  };
};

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
      title={props.title}
      isOpen={disclosure.isOpen}
      onClose={disclosure.onClose}
      shouldRemoveClose={true}
      okButtonAction={() => props.action(disclosure.onClose, setLoading)}
      okButtonTitle={props.actionButtonText}
      okButtonProps={props.actionButtonProps}
      cancelButtonTitle={props.cancelButtonText}
      cancelButtonProps={props.cancelButtonProps}
      awaiting={loading}
      modalProps={{ size: "2xl", ...props.modalProps }}
      onCloseComplete={() => actionStackStore.removeItem(props.id)}
    >
      {props.children}
    </DialogBox>
  );
}
