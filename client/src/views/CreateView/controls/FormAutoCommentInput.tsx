import {
  Flex,
  FormControl,
  FormErrorMessage,
  FormLabel,
  Textarea,
} from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
}

export function FormAutoCommentInput(props: Props) {
  return (
    <FormControl
      isInvalid={
        props.formik.touched.comment === true &&
        props.formik.errors.comment !== undefined
      }
    >
      <FormLabel htmlFor="comment" userSelect="none">
        Comment
      </FormLabel>
      <Textarea
        backgroundColor="bg-surface"
        id="comment"
        {...props.formik.getFieldProps("comment")}
      />
      <FormErrorMessage>
        {props.formik.errors.comment as string}
      </FormErrorMessage>
    </FormControl>
  );
}
