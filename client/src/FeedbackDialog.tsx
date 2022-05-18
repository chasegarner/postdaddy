import {
  FormControl,
  FormHelperText,
  FormLabel,
  Textarea,
  useToast,
} from "@chakra-ui/react";
import React, { useRef, useState } from "react";
import { Response } from "superagent";
import DialogBox from "./components/DialogBox";
import {
  generateNotification,
  NotificationType,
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
  const toast = useToast();
  return (
    <>
      <DialogBox
        okButtonAction={() => {
          setIsLoading(true);
          callPost(
            "/feedback",
            { message: message, version: process.env["GIT_VERSION"] as string },
            () => {
              props.onClose();
              setMessage("");
              setIsLoading(false);
              generateNotification(
                {
                  title: "Feedback Sent",
                  description: "Thank you.",
                  type: NotificationType.Informational,
                  hasClose: true,
                },
                toast
              );
            },
            (response) => {
              generateNotification(
                {
                  title: "Could not send feedback.",
                  description: response.body["error"],
                  type: NotificationType.Error,
                  hasClose: true,
                },
                toast
              );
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
  const toast = useToast();
  return (
    <>
      <DialogBox
        okButtonAction={() => {
          setIsLoading(true);
          callPost(
            "/bug",
            {
              message: message,
              user_agent: navigator.userAgent,
              version: process.env["GIT_VERSION"] as string,
            },
            () => {
              props.onClose();
              setMessage("");
              setIsLoading(false);
              generateNotification(
                {
                  title: "Feedback Sent",
                  description: "Thank you.",
                  type: NotificationType.Informational,
                  hasClose: true,
                },
                toast
              );
            },
            (response) => {
              generateNotification(
                {
                  title: "Could not send bug report.",
                  description: response.body["error"],
                  type: NotificationType.Error,
                  hasClose: true,
                },
                toast
              );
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
  failure: (response: Response) => void
) {
  const response = await runPostRequest(
    `https://api.${SERVICE_URL}/v1/support${path}`,
    body
  );

  if (response.statusCode === 200) {
    success();
  } else {
    failure(response);
  }
}

export default FeedbackDialog;
