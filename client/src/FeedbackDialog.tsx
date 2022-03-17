import {
  FormControl,
  FormHelperText,
  FormLabel,
  Textarea,
  useDisclosure,
} from "@chakra-ui/react";
import React, { useRef, useState } from "react";
import { Alert } from "./components/Alert";
import DialogBox from "./components/DialogBox";
import { runPostRequest } from "./utils";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

function FeedbackDialog(props: Props) {
  const alertState = useDisclosure();
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const initialFocusRef = useRef(null);
  return (
    <>
      <DialogBox
        okButtonAction={() => {
          setIsLoading(true);
          callPost(
            "/feedback",
            { message: message },
            () => {
              props.onClose();
              setMessage("");
              setIsLoading(false);
              alertState.onOpen();
            },
            () => {
              alert("failed");
              setIsLoading(false);
            }
          );
        }}
        title="Request a Feature/Send Feedback"
        isOpen={props.isOpen}
        onClose={props.onClose}
        modalProps={{
          initialFocusRef: initialFocusRef,
          closeOnEsc: !isLoading,
          closeOnOverlayClick: !isLoading,
        }}
        okButtonProps={{ isLoading }}
        cancelButtonProps={{ isDisabled: isLoading }}
        closeButtonProps={{ isDisabled: isLoading }}
      >
        <FormControl>
          <FormLabel>Type your message:</FormLabel>
          <Textarea
            isDisabled={isLoading}
            ref={initialFocusRef}
            value={message}
            onChange={(n) => setMessage(n.target.value)}
          ></Textarea>
          <FormHelperText>{"We'll respond soon."}</FormHelperText>
        </FormControl>
      </DialogBox>
      <Alert
        title="Feedback Sent"
        message="Thank you."
        isVisible={alertState.isOpen}
        onClose={alertState.onClose}
      ></Alert>
    </>
  );
}

export function BugReportingDialog(props: Props) {
  const alertState = useDisclosure();
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const initialFocusRef = useRef(null);
  return (
    <>
      <DialogBox
        okButtonAction={() => {
          setIsLoading(true);
          callPost(
            "/feedback",
            { message: message, user_agent: navigator.userAgent },
            () => {
              props.onClose();
              setMessage("");
              setIsLoading(false);
              alertState.onOpen();
            },
            () => {
              alert("failed");
              setIsLoading(false);
            }
          );
        }}
        title="Report a Bug/Problem"
        isOpen={props.isOpen}
        onClose={props.onClose}
        modalProps={{
          initialFocusRef: initialFocusRef,
          closeOnEsc: !isLoading,
          closeOnOverlayClick: !isLoading,
        }}
        okButtonProps={{ isLoading }}
        cancelButtonProps={{ isDisabled: isLoading }}
        closeButtonProps={{ isDisabled: isLoading }}
      >
        <FormControl>
          <FormLabel>
            {"Please describe the issue. (The more detail the better!)"}
          </FormLabel>
          <Textarea
            isDisabled={isLoading}
            ref={initialFocusRef}
            value={message}
            onChange={(n) => setMessage(n.target.value)}
          ></Textarea>
          <FormHelperText>{"We'll respond soon."}</FormHelperText>
        </FormControl>
      </DialogBox>
      <Alert
        title="Feedback Sent"
        message="Thank you."
        isVisible={alertState.isOpen}
        onClose={alertState.onClose}
      ></Alert>
    </>
  );
}

async function callPost(
  path: string,
  body: object,
  success: () => void,
  failure: (error: Error | string) => void
) {
  try {
    await runPostRequest(
      `https://api.of-tools-beta.xyz/v1/support${path}`,
      body
    );
    success();
  } catch (error) {
    let narrowedError: string | Error;
    if (error instanceof Error) {
      narrowedError = error;
    } else if (typeof error === "string") {
      narrowedError = error;
    } else {
      narrowedError = "An error occurred";
    }
    failure(narrowedError);
  }
}

export default FeedbackDialog;
