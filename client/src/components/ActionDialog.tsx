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
  closeMe: () => void;
}

let key = 0;

export const useActionModal = () => {
  function showModal(options: ModalOptions) {
    const thisKey = key;
    const modal = (
      <ManagedDialog
        {...options}
        closeMe={() => actionStackStore.closeItem(thisKey)}
        key={thisKey}
      >
        {options.children}
      </ManagedDialog>
    );
    actionStackStore.push({
      element: modal,
      id: thisKey,
      closeRequested: false,
    });

    key += 1;
  }

  function pushModal<OwnProps>(
    modal: (props: ManagableDialogProps & OwnProps) => JSX.Element,
    ownProps: OwnProps
  ) {
    const thisKey = key;
    actionStackStore.push({
      element: (
        <ManagedDialogShim key={thisKey} id={thisKey}>
          {(managed) => {
            const managedProps: ManagableDialogProps = {
              isOpen: managed.isOpen,
              onClose: managed.onClose,
            };
            return modal({
              ...managedProps,
              ...ownProps,
            });
          }}
        </ManagedDialogShim>
      ),
      id: thisKey,
      closeRequested: false,
    });

    key += 1;
  }

  return {
    showModal,
    pushModal,
  };
};

export interface ManagableDialogProps {
  isOpen: boolean;
  onClose: () => void;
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

  function closeIt() {
    disclosure.onClose();
    actionStackStore.closeItem(props.id);
  }

  return props.children({
    isOpen: disclosure.isOpen,
    onClose: closeIt,
  });
}

export function ManagedDialog(props: Props) {
  const disclosure = useDisclosure();
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    disclosure.onOpen();
  }, []);

  function closeIt() {
    disclosure.onClose();
    props.closeMe();
  }

  return (
    <DialogBox
      title={props.title}
      isOpen={disclosure.isOpen}
      onClose={closeIt}
      shouldRemoveClose={true}
      okButtonAction={() => props.action(closeIt, setLoading)}
      okButtonTitle={props.actionButtonText}
      okButtonProps={props.actionButtonProps}
      cancelButtonTitle={props.cancelButtonText}
      cancelButtonProps={props.cancelButtonProps}
      awaiting={loading}
      modalProps={{ size: "2xl", ...props.modalProps }}
    >
      {props.children}
    </DialogBox>
  );
}
