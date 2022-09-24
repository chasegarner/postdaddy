import { useDisclosure } from "@chakra-ui/react";
import React from "react";
import { actionStackStore } from "../utilities/ActionStack/action-stack.store";
import DialogBox from "./DialogBox";

interface ModalOptions {
  title: string;
  children: React.ReactNode;
  action: () => void;
  actionButtonText: string;
}

interface Props extends ModalOptions {
  closeMe: () => void;
}

let key = 0;

export const useActionModal = () => {
  function showModal(options: ModalOptions) {
    const thisKey = key;
    const modal = (
      <ActionDialog
        {...options}
        closeMe={() => actionStackStore.closeItem(thisKey)}
        key={key}
      >
        {options.children}
      </ActionDialog>
    );
    actionStackStore.push({
      element: modal,
      id: thisKey,
      closeRequested: false,
    });

    key += 1;
  }

  return {
    showModal,
  };
};

export function ActionDialog(props: Props) {
  const disclosure = useDisclosure();

  React.useEffect(() => {
    disclosure.onOpen();
  }, []);

  return (
    <DialogBox
      title={props.title}
      isOpen={disclosure.isOpen}
      onClose={() => {
        disclosure.onClose();
        props.closeMe();
      }}
      shouldRemoveClose={true}
      okButtonAction={props.action}
    >
      {props.children}
    </DialogBox>
  );
}
