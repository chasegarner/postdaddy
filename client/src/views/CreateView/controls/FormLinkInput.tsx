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
  mode: "label" | "placeholder";
}

export function FormLinkInput(props: Props) {
  return (
    <FormControl
      isInvalid={
        props.formik.touched.link === true &&
        props.formik.errors.link !== undefined
      }
    >
      {props.mode === "label" && (
        <FormLabel htmlFor="link" userSelect="none">
          Post Link
        </FormLabel>
      )}
      <InputGroup>
        <Input
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          id="link"
          isRequired
          spellCheck="false"
          {...props.formik.getFieldProps("link")}
          placeholder={props.mode === "placeholder" ? "Link (URL)" : undefined}
        />
      </InputGroup>
      <FormErrorMessage>{props.formik.errors.link as string}</FormErrorMessage>
    </FormControl>
  );
}
