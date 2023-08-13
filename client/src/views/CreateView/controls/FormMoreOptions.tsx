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
    <Flex direction="column">
      <FormLabel userSelect="none">More Options</FormLabel>
      <Stack
        backgroundColor="bg-surface"
        borderRadius="lg"
        borderWidth="1px"
        direction={isDesktop ? "row" : "column"}
        padding={4}
        spacing="5"
      >
        <OptionFormControl isDesktop={isDesktop}>
          <FormLabel htmlFor="send-replies-to-inbox" mb="0" userSelect="none">
            Send Replies to Inbox
          </FormLabel>
          <Switch
            id="send-replies-to-inbox"
            isChecked={props.formik.values.repliesToInbox}
            size="md"
            {...props.formik.getFieldProps("repliesToInbox")}
          />
        </OptionFormControl>
        <OptionFormControl isDesktop={isDesktop}>
          <FormLabel htmlFor="add-a-comment" mb="0" userSelect="none">
            Include a Comment
          </FormLabel>
          <Switch
            id="add-a-comment"
            isChecked={props.formik.values.addComment}
            size="md"
            {...props.formik.getFieldProps("addComment")}
          />
        </OptionFormControl>
        <OptionFormControl isDesktop={isDesktop}>
          <FormLabel htmlFor="enable-post-deletion" mb="0" userSelect="none">
            Use Automatic Post Deletion
          </FormLabel>
          <Switch
            id="enable-post-deletion"
            isChecked={props.formik.values.postDeletionEnabled}
            size="md"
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
      alignItems="center"
      display="flex"
      justifyContent={isDesktop ? undefined : "space-between"}
    >
      {children}
    </FormControl>
  );
}
