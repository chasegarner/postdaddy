import {
  Flex,
  FlexProps,
  FormControl,
  FormLabel,
  Switch,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithSendRepliesField = Pick<
  CreateStandalonePostState,
  "repliesToInbox"
>;

interface Props<T extends FormikWithSendRepliesField> {
  formik: FormikProps<T>;
  flexProps?: FlexProps;
}

export function FormRedditPostOptions<T extends FormikWithSendRepliesField>(
  props: Props<T>,
) {
  const { formik, flexProps } = props;
  const isDesktop = useIsDesktop();

  return (
    <Flex {...flexProps}>
      <OptionFormControl isDesktop={isDesktop}>
        <FormLabel htmlFor="send-replies-to-inbox" mb="0" userSelect="none">
          Send Replies to Reddit Inbox
        </FormLabel>
        <Switch
          id="send-replies-to-inbox"
          isChecked={formik.values.repliesToInbox}
          size="md"
          {...formik.getFieldProps("repliesToInbox")}
        />
      </OptionFormControl>
    </Flex>
  );
}

function OptionFormControl({
  children,
  isDesktop,
}: {
  children: React.ReactNode;
  isDesktop: boolean;
}) {
  return (
    <FormControl
      alignItems="center"
      display="flex"
      justifyContent={"space-between"}
    >
      {children}
    </FormControl>
  );
}
