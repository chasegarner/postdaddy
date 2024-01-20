import {
  Checkbox,
  Flex,
  FlexProps,
  FormControl,
  FormLabel,
  Stack,
  Switch,
} from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  formik: FormikType;
  flexProps?: FlexProps;
  mode: "label" | "placeholder";
}

export function FormRedditSendReplies(props: Props) {
  const { formik, mode, flexProps } = props;
  const isDesktop = useIsDesktop();

  return (
    <Flex {...flexProps}>
      <FormControl>
        {mode === "label" && (
          <FormLabel htmlFor="send-replies-to-inbox" mb="0" userSelect="none">
            Post Options
          </FormLabel>
        )}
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
