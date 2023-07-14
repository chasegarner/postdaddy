import { Flex, FormControl, FormLabel, Stack, Switch } from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  formik: FormikType;
}

export function FormMoreOptions(props: Props) {
  const isDesktop = useIsDesktop();

  return (
    <Flex direction={"column"}>
      <FormLabel userSelect={"none"}>More Options</FormLabel>
      <Stack
        borderWidth="1px"
        backgroundColor="bg-surface"
        padding={4}
        spacing={"5"}
        borderRadius="lg"
        direction={isDesktop ? "row" : "column"}
      >
        <OptionFormControl isDesktop={isDesktop}>
          <FormLabel userSelect={"none"} htmlFor="send-replies-to-inbox" mb="0">
            Send Replies to Inbox
          </FormLabel>
          <Switch
            id="send-replies-to-inbox"
            size={"md"}
            isChecked={props.formik.values.repliesToInbox}
            {...props.formik.getFieldProps("repliesToInbox")}
          />
        </OptionFormControl>
        <OptionFormControl isDesktop={isDesktop}>
          <FormLabel userSelect={"none"} htmlFor="add-a-comment" mb="0">
            Include a Comment
          </FormLabel>
          <Switch
            id="add-a-comment"
            size={"md"}
            isChecked={props.formik.values.addComment}
            {...props.formik.getFieldProps("addComment")}
          />
        </OptionFormControl>
        <OptionFormControl isDesktop={isDesktop}>
          <FormLabel userSelect={"none"} htmlFor="enable-post-deletion" mb="0">
            Use Automatic Post Deletion
          </FormLabel>
          <Switch
            id="enable-post-deletion"
            size={"md"}
            isChecked={props.formik.values.postDeletionEnabled}
            {...props.formik.getFieldProps("postDeletionEnabled")}
          />
        </OptionFormControl>
      </Stack>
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
      display="flex"
      alignItems="center"
      justifyContent={isDesktop ? undefined : "space-between"}
    >
      {children}
    </FormControl>
  );
}
