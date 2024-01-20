import {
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
}

export function FormRedditPostOptions(props: Props) {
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
