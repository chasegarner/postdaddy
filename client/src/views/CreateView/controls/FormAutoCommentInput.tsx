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
      <FormLabel userSelect={"none"} htmlFor="comment">
        Comment
      </FormLabel>
      <Textarea
        id="comment"
        backgroundColor={"bg-surface"}
        {...props.formik.getFieldProps("comment")}
      ></Textarea>
      <FormErrorMessage>
        {props.formik.errors.comment as string}
      </FormErrorMessage>
    </FormControl>
  );
}
