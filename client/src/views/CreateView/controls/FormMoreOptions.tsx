import { Flex, FormControl, FormLabel, Stack, Switch } from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
}

export function FormMoreOptions(props: Props) {
  return (
    <Flex direction={"column"}>
      <FormLabel>More Options</FormLabel>
      <Stack
        borderWidth="1px"
        backgroundColor="bg-surface"
        padding={4}
        spacing={"5"}
        borderRadius="lg"
        direction={{ base: "row" }}
      >
        <FormControl display="flex" alignItems="center">
          <FormLabel htmlFor="send-replies-to-inbox" mb="0">
            Send Replies to Inbox
          </FormLabel>
          <Switch
            id="send-replies-to-inbox"
            size={"md"}
            isChecked={props.formik.values.repliesToInbox}
            {...props.formik.getFieldProps("repliesToInbox")}
          />
        </FormControl>
        <FormControl display="flex" alignItems="center">
          <FormLabel htmlFor="add-a-comment" mb="0">
            Add a Comment
          </FormLabel>
          <Switch
            id="add-a-comment"
            size={"md"}
            isChecked={props.formik.values.addComment}
            {...props.formik.getFieldProps("addComment")}
          />
        </FormControl>
        <FormControl display="flex" alignItems="center">
          <FormLabel htmlFor="enable-post-deletion" mb="0">
            Enable Post Deletion
          </FormLabel>
          <Switch
            id="enable-post-deletion"
            size={"md"}
            isChecked={props.formik.values.postDeletionEnabled}
            {...props.formik.getFieldProps("postDeletionEnabled")}
          />
        </FormControl>
      </Stack>
    </Flex>
  );
}
