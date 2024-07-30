import {
  Checkbox,
  Flex,
  FlexProps,
  FormControl,
  FormLabel,
} from "@chakra-ui/react";
import React from "react";
import { CreateStandalonePostState } from "@/model/standalone";
import { FormikProps } from "formik";

type FormikWithSendRepliesField = Pick<
  CreateStandalonePostState,
  "repliesToInbox"
>;

interface Props<T extends FormikWithSendRepliesField> {
  formik: FormikProps<T>;
  flexProps?: FlexProps;
  mode: "label" | "placeholder";
}

export function FormRedditSendReplies<T extends FormikWithSendRepliesField>(
  props: Props<T>,
) {
  const { formik, mode, flexProps } = props;

  return (
    <Flex {...flexProps}>
      <FormControl>
        {mode === "label" && (
          <FormLabel htmlFor="send-replies-to-inbox" mb="0" userSelect="none">
            Post Options
          </FormLabel>
        )}
        {/* TODO: Bug here probably */}
        <Checkbox
          id="send-replies-to-inbox"
          isChecked={formik.values.repliesToInbox}
          size="md"
          {...formik.getFieldProps("repliesToInbox")}
        >
          Send Replies to Reddit Inbox
        </Checkbox>
      </FormControl>
    </Flex>
  );
}
