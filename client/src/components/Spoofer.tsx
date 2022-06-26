import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Input,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import DialogBox from "./DialogBox";
import * as Yup from "yup";
import { useFormik } from "formik";
import { reloadUserInfo, useUserInfo } from "../context/UserInfoContext";
import {
  generateNotification,
  NotificationType,
} from "../context/NotificationContext";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const SpooferSchema = Yup.object().shape({
  email: Yup.string().trim().email().required("An email address is required."),
});

export function Spoofer(props: Props) {
  const userInfo = useUserInfo();
  const toast = useToast();
  const formik = useFormik({
    initialValues: { email: "" },
    validationSchema: SpooferSchema,
    onSubmit: async (values) => console.log(values),
    validateOnMount: true,
  });

  const initialFocusRef = React.useRef(null);
  const [isLoading, setIsLoading] = React.useState(false);

  async function setSpoof(spoofedEmail: string) {
    localStorage.removeItem("team");
    localStorage.removeItem("context");
    localStorage.setItem("spoofedEmail", spoofedEmail);
    return await reloadUserInfo(userInfo.dispatch, true, () =>
      localStorage.removeItem("spoofedEmail")
    );
  }

  function exitDialog() {
    props.onClose();
    formik.resetForm();
  }

  return (
    <DialogBox
      title="Spoof a user"
      isOpen={props.isOpen}
      onClose={exitDialog}
      okButtonAction={async () => {
        setIsLoading(true);
        const [success, response] = await setSpoof(formik.values.email);
        setIsLoading(false);
        if (success) {
          exitDialog();
        } else {
          generateNotification(
            {
              title: "Could not spoof user.",
              description: response.body["error"],
              type: NotificationType.Error,
              hasClose: true,
            },
            toast
          );
        }
      }}
      awaiting={isLoading}
      modalProps={{
        initialFocusRef: initialFocusRef,
      }}
    >
      <Stack spacing={4}>
        <FormControl
          isInvalid={
            formik.touched.email === true && formik.errors.email !== undefined
          }
        >
          <FormLabel>Customer Email Address</FormLabel>
          <Input
            isDisabled={isLoading}
            ref={initialFocusRef}
            type="search"
            autoComplete="off"
            {...formik.getFieldProps("email")}
          ></Input>
          <FormErrorMessage>{formik.errors.email}</FormErrorMessage>
        </FormControl>
      </Stack>
    </DialogBox>
  );
}
