import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Input,
  InputGroup,
  InputRightAddon,
} from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  overriddenLength: number | undefined;
}

export function FormTitleInput(props: Props) {
  return (
    <FormControl
      isInvalid={
        props.formik.touched.title === true &&
        props.formik.errors.title !== undefined
      }
    >
      <FormLabel htmlFor="title" userSelect="none">
        Post Title
      </FormLabel>
      <InputGroup>
        <Input
          autoComplete="off"
          id="title"
          isRequired
          {...props.formik.getFieldProps("title")}
        />
        <InputRightAddon userSelect="none">
          {props.formik.values.title.trim().length}/
          {props.overriddenLength ?? 300}
        </InputRightAddon>
      </InputGroup>
      <FormErrorMessage>{props.formik.errors.title}</FormErrorMessage>
    </FormControl>
  );
}
