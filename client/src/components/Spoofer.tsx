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
import { showErrorNotification } from "../context/NotificationContext";
import { attemptSpoof } from "../team";
import { useReloadApplicationState } from "../context/ApplicationStateContext";
import { useNavigate } from "react-router-dom";
import { Paths } from "../routes";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const SpooferSchema = Yup.object().shape({
  email: Yup.string().trim().email().required("An email address is required."),
});

export function Spoofer(props: Props) {
  const reloadApplicationState = useReloadApplicationState();
  const navigate = useNavigate();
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
      reloadApplicationState,
    );
    setIsLoading(false);
    if (success) {
      navigate(Paths.ScheduledPosts);
      exitDialog();
    } else {
      showErrorNotification(toast, "Could not spoof user.", response);
    }
  }

  function exitDialog() {
    props.onClose();
    formik.resetForm();
  }

  return (
    <DialogBox
      awaiting={isLoading}
      cancelButtonProps={{ variant: "outline" }}
      isOpen={props.isOpen}
      modalProps={{
        initialFocusRef,
      }}
      okButtonAction={spoofUser}
      okButtonProps={{
        isDisabled: formik.values.email.trim() === "",
      }}
      okButtonTitle="Spoof User"
      onClose={exitDialog}
      shouldRemoveClose
      title="Spoof a user"
    >
      <Stack spacing={4}>
        <FormControl>
          <FormLabel userSelect="none">Customer Email Address</FormLabel>
          <Input
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            isDisabled={isLoading}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                spoofUser();
              }
            }}
            ref={initialFocusRef}
            spellCheck="false"
            {...formik.getFieldProps("email")}
          />
        </FormControl>
      </Stack>
    </DialogBox>
  );
}
