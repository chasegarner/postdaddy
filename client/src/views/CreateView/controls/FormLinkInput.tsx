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

export function FormLinkInput(props: Props) {
  return (
    <FormControl
      isInvalid={
        props.formik.touched.link === true &&
        props.formik.errors.link !== undefined
      }
    >
      <FormLabel htmlFor="link" userSelect="none">
        Post Link
      </FormLabel>
      <InputGroup>
        <Input
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          id="link"
          isRequired
          spellCheck="false"
          {...props.formik.getFieldProps("link")}
        />
      </InputGroup>
      <FormErrorMessage>{props.formik.errors.link as string}</FormErrorMessage>
    </FormControl>
  );
}
