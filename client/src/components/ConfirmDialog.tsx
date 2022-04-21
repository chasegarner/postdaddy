import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Button,
  Spinner,
} from "@chakra-ui/react";
import React from "react";

interface Props {
  title: string;
  description: string | React.ReactNode;
  actionName?: string;
  isOpen: boolean;
  cancelAction: () => void;
  okAction: () => void;
  awaiting: boolean;
}

export function ConfirmDialog(props: Props) {
  const cancelRef = React.useRef(null);

  return (
    <AlertDialog
      isOpen={props.isOpen}
      leastDestructiveRef={cancelRef}
      onClose={props.cancelAction}
      closeOnEsc={!props.awaiting}
      closeOnOverlayClick={!props.awaiting}
    >
      <AlertDialogOverlay>
        <AlertDialogContent>
          <AlertDialogHeader fontSize="lg" fontWeight="bold">
            {props.title}
          </AlertDialogHeader>

          <AlertDialogBody>{props.description}</AlertDialogBody>

          <AlertDialogFooter>
            <Button
              isDisabled={props.awaiting}
              ref={cancelRef}
              onClick={props.cancelAction}
            >
              Cancel
            </Button>
            <Button
              colorScheme="red"
              isLoading={props.awaiting}
              onClick={props.okAction}
              ml={3}
            >
              {props.actionName ?? "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialogOverlay>
    </AlertDialog>
  );
}

export default ConfirmDialog;
