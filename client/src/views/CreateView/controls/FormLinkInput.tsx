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
      <FormLabel userSelect={"none"} htmlFor="link">
        Post Link
      </FormLabel>
      <InputGroup>
        <Input
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck="false"
          id="link"
          isRequired={true}
          {...props.formik.getFieldProps("link")}
        />
      </InputGroup>
      <FormErrorMessage>{props.formik.errors.link as string}</FormErrorMessage>
    </FormControl>
  );
}
