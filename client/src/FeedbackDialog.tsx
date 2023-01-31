import {
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  Select,
  Stack,
  Textarea,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import { useFormik } from "formik";
import React, { useRef, useState } from "react";
import { DialogBox } from "./components/DialogBox";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "./context/NotificationContext";
import * as Yup from "yup";
import { sendSupportRequest } from "./api/support";
import { useApplicationContext } from "./context/UserInfoContext";

// TODO: Need a stack for Alerts...

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const ContactSchema = Yup.object().shape({
  topic: Yup.string()
    .oneOf([
      "general-support",
      "feature-request",
      "bug-report",
      "billing-issue",
      "other",
    ])
    .required("Please select a support topic."),
  message: Yup.string()
    .min(20, "Please enter a message longer than 20 characters.")
    .trim()
    .required("Please enter a message."),
});

export function SupportDialog(props: Props) {
  const [isLoading, setIsLoading] = useState(false);
  const initialFocusRef = useRef(null);
  const toast = useToast();
  const formik = useFormik({
    initialValues: { topic: "", message: "" },
    validationSchema: ContactSchema,
    onSubmit: async (values) => {},
    validateOnMount: true,
  });
  const appContext = useApplicationContext();
  const isPaidUser =
    appContext.subscription.current.plan !== "none-personal" &&
    appContext.subscription.current.plan !== "none-team";

  return (
    <>
      <DialogBox
        okButtonAction={async () => {
          setIsLoading(true);
          const [success, response] = await sendSupportRequest(formik.values);

          if (success) {
            props.onClose();
            formik.resetForm();
            setIsLoading(false);
            generateNotification(
              {
                title: "Support Request Sent",
                description: "Thank you. We'll review it as soon as we can.",
                type: NotificationType.Informational,
                hasClose: true,
              },
              toast
            );
          } else {
            showApiError(toast, "Failed to send report request.", response);
          }

          setIsLoading(false);
        }}
        title="Contact Support"
        isOpen={props.isOpen}
        onClose={props.onClose}
        modalProps={{
          initialFocusRef: initialFocusRef,
          closeOnEsc: !isLoading,
          closeOnOverlayClick: !isLoading,
        }}
        okButtonProps={{ isLoading, isDisabled: !formik.isValid }}
        cancelButtonProps={{ isDisabled: isLoading }}
        closeButtonProps={{ isDisabled: isLoading }}
      >
        <Stack spacing={4}>
          <FormControl
            isInvalid={
              formik.touched.topic && formik.errors.topic !== undefined
            }
            isDisabled={isLoading}
          >
            <FormLabel>{"Reason for contact:"}</FormLabel>
            <Select
              borderColor={useColorModeValue("gray.200", "gray.600")}
              {...formik.getFieldProps("topic")}
            >
              <option value="">(pick one)</option>
              <option value={"general-support"}>General Support</option>
              <option value={"feature-request"}>Feature Request</option>
              <option value={"bug-report"}>Bug Report</option>
              <option value={"billing-issue"}>Billing Issue</option>
              <option value={"other"}>Other</option>
            </Select>
            <FormErrorMessage>{formik.errors.topic}</FormErrorMessage>
          </FormControl>
          <FormControl
            isInvalid={
              formik.touched.message && formik.errors.message !== undefined
            }
            isDisabled={isLoading}
          >
            <FormLabel>{"Please describe the issue:"}</FormLabel>
            <Textarea
              borderColor={useColorModeValue("gray.200", "gray.600")}
              isDisabled={isLoading}
              {...formik.getFieldProps("message")}
            ></Textarea>
            <FormErrorMessage>{formik.errors.message}</FormErrorMessage>
            <FormHelperText>
              Response time:{" "}
              {isPaidUser
                ? "within 1-2 days (premium support)"
                : "within 3-5 days (standard support)"}
            </FormHelperText>
          </FormControl>
        </Stack>
      </DialogBox>
    </>
  );
}
