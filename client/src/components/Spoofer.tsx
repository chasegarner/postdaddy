import {
  FormControl,
  FormLabel,
  Input,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { DialogBox } from "./DialogBox";
import * as Yup from "yup";
import { useFormik } from "formik";
import { showApiError } from "../context/NotificationContext";
import { attemptSpoof } from "../team";
import { useContextDispatch } from "../context/UserInfoContext";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const SpooferSchema = Yup.object().shape({
  email: Yup.string().trim().email().required("An email address is required."),
});

export function Spoofer(props: Props) {
  const contextDispatch = useContextDispatch();
  const toast = useToast();
  const formik = useFormik({
    initialValues: { email: "" },
    validationSchema: SpooferSchema,
    onSubmit: async (values) => {},
    validateOnMount: false,
  });

  const initialFocusRef = React.useRef(null);
  const [isLoading, setIsLoading] = React.useState(false);

  async function spoofUser() {
    setIsLoading(true);
    const [success, response] = await attemptSpoof(
      formik.values.email,
      contextDispatch
    );
    setIsLoading(false);
    if (success) {
      exitDialog();
    } else {
      showApiError(toast, "Could not spoof user.", response);
    }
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
      okButtonTitle="Spoof User"
      okButtonAction={spoofUser}
      okButtonProps={{
        isDisabled: formik.values.email.trim() === "",
      }}
      cancelButtonProps={{ variant: "outline" }}
      shouldRemoveClose={true}
      awaiting={isLoading}
      modalProps={{
        initialFocusRef: initialFocusRef,
      }}
    >
      <Stack spacing={4}>
        <FormControl>
          <FormLabel>Customer Email Address</FormLabel>
          <Input
            isDisabled={isLoading}
            ref={initialFocusRef}
            type="search"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck="false"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                spoofUser();
              }
            }}
            {...formik.getFieldProps("email")}
          ></Input>
        </FormControl>
      </Stack>
    </DialogBox>
  );
}
