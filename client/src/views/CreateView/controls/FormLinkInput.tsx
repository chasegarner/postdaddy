import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Input,
  InputGroup,
} from "@chakra-ui/react";
import React from "react";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithLinkField = Pick<CreateStandalonePostState, "link">;

interface Props<T extends FormikWithLinkField> {
  formik: FormikProps<T>;
  mode: "label" | "placeholder";
}

export function FormLinkInput<T extends FormikWithLinkField>(props: Props<T>) {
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
