import {
  FormControl,
  FormHelperText,
  FormLabel,
  Textarea,
  useToast,
} from "@chakra-ui/react";
import React, { useRef, useState } from "react";
import { sendBugReport, sendFeedback } from "./api/support";
import DialogBox from "./components/DialogBox";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "./context/NotificationContext";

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
        okButtonAction={async () => {
          setIsLoading(true);
          const [success, response] = await sendFeedback(message);
          if (success) {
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
          } else {
            showApiError(toast, "Could not send feedback.", response);
          }
          setIsLoading(false);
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
        okButtonAction={async () => {
          setIsLoading(true);
          const [success, response] = await sendBugReport(message);

          if (success) {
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
          } else {
            showApiError(toast, "Could not send bug report.", response);
          }

          setIsLoading(false);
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

export default FeedbackDialog;
