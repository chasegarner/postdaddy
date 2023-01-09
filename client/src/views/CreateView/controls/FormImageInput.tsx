import {
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
} from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
}

export function FormImageInput(props: Props) {
  return (
    <FormControl>
      <FormLabel htmlFor="link">Image Upload</FormLabel>
      <Input {...props.formik.getFieldProps("fileId")} />
      {/* <FormHelperText>Images are anonymously uploaded to imgur.</FormHelperText> */}
    </FormControl>
  );
}
