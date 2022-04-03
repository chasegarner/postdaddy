import {
  FormControl,
  FormHelperText,
  FormLabel,
  Textarea,
} from "@chakra-ui/react";
import React, { useRef, useState } from "react";
import DialogBox from "./components/DialogBox";
import {
  NotificationType,
  useNotificationInfo,
} from "./context/NotificationContext";
import { runPostRequest } from "./utils";

// TODO: Need a stack for Alerts...

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

function FeedbackDialog(props: Props) {
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const initialFocusRef = useRef(null);
  const notificationInfo = useNotificationInfo();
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
              notificationInfo.dispatch({
                type: "push",
                notification: {
                  title: "Feedback Sent",
                  description: "Thank you.",
                  type: NotificationType.Informational,
                  hasClose: true,
                },
              });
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
    </>
  );
}

export function BugReportingDialog(props: Props) {
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const initialFocusRef = useRef(null);
  const notificationInfo = useNotificationInfo();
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
              notificationInfo.dispatch({
                type: "push",
                notification: {
                  title: "Feedback Sent",
                  description: "Thank you.",
                  type: NotificationType.Informational,
                  hasClose: true,
                },
              });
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
