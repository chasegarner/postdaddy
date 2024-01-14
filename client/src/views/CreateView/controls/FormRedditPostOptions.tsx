import { Flex, FormControl, FormLabel, Stack, Switch } from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  formik: FormikType;
}

export function FormRedditPostOptions(props: Props) {
  const isDesktop = useIsDesktop();

  return (
    <Flex direction="column">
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
            Send Replies to Reddit Inbox
          </FormLabel>
          <Switch
            id="send-replies-to-inbox"
            isChecked={props.formik.values.repliesToInbox}
            size="md"
            {...props.formik.getFieldProps("repliesToInbox")}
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
      justifyContent={"space-between"}
    >
      {children}
    </FormControl>
  );
}
