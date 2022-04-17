import { Button, Stack, StackProps, Text } from "@chakra-ui/react";
import * as React from "react";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";

export const DangerZoneSettings = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Danger zone"
      description="Irreversible and destructive actions"
      size={"sm"}
    />
    <Card>
      <Text fontWeight="bold">Delete Schedule account</Text>
      <Text fontSize="sm" mt="1" mb="3">
        Deletes your account, all content, any teams you own, and all future
        posts.
      </Text>
      <Button colorScheme="red" size={"sm"}>
        Delete account
      </Button>
    </Card>
  </Stack>
);
