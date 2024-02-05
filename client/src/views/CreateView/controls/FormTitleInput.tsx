import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Input,
  InputGroup,
  InputRightAddon,
} from "@chakra-ui/react";
import React from "react";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithTitleField = Pick<CreateStandalonePostState, "title">;

interface Props<T extends FormikWithTitleField> {
  formik: FormikProps<T>;
  overriddenLength: number | undefined;
  mode: "label" | "placeholder";
}

export function FormTitleInput<T extends FormikWithTitleField>(
  props: Props<T>,
) {
  return (
    <FormControl
      isInvalid={
        props.formik.touched.title === true &&
        props.formik.errors.title !== undefined
      }
    >
      {props.mode === "label" && (
        <FormLabel htmlFor="title" userSelect="none">
          Post Title
        </FormLabel>
      )}
      <InputGroup>
        <Input
          autoComplete="off"
          id="title"
          isRequired
          placeholder={props.mode === "placeholder" ? "Title" : undefined}
          {...props.formik.getFieldProps("title")}
        />
        <InputRightAddon userSelect="none">
          {props.formik.values.title.trim().length}/
          {props.overriddenLength ?? 300}
        </InputRightAddon>
      </InputGroup>
      <FormErrorMessage>{props.formik.errors.title as string}</FormErrorMessage>
    </FormControl>
  );
}
