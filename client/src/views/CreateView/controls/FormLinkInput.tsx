import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Input,
  InputGroup,
} from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
}

// TODO: This should use validation rules, since some subreddits have domain black/whitelists

export function FormLinkInput(props: Props) {
  return (
    <FormControl
      isInvalid={
        props.formik.touched.link === true &&
        props.formik.errors.link !== undefined
      }
    >
      <FormLabel htmlFor="link">Post Link</FormLabel>
      <InputGroup>
        <Input
          id="link"
          isRequired={true}
          {...props.formik.getFieldProps("link")}
        />
      </InputGroup>
      <FormErrorMessage>{props.formik.errors.link as string}</FormErrorMessage>
    </FormControl>
  );
}
