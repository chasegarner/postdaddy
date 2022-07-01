import { Stack, StackProps } from "@chakra-ui/react";
import * as React from "react";
import {
  ActionOptionStack,
  ActionOption,
} from "../../components/ActionOptionStack";
import { Card } from "../../components/Card";
import { runDeleteRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";

export function buildOptions(): ActionOption[] {
  return [
    {
      name: "Delete all scheduled posts",
      description:
        "Deletes all currently scheduled posts from the queue. Does not delete content or records of completed posts.",
      actionLabel: "Delete posts",
      buttonColorScheme: "blue",
      onClick: async () => {
        const response = await deleteScheduledPosts();
        alert(response.statusCode);
      },
      implemented: true,
    },
    {
      name: "Delete Agent account",
      description:
        "Deletes your account, all content, any teams you own, all scheduled posts, and all data associated with your account.",
      actionLabel: "Delete account",
      buttonColorScheme: "red",
      onClick: () => alert("Clicked"),
      implemented: false,
    },
  ];
}

export const DangerZoneSettings = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Danger Zone"
      description="Irreversible and destructive actions"
      size={"xs"}
    />
    <Card>
      <ActionOptionStack actions={buildOptions()} />
    </Card>
  </Stack>
);

async function deleteScheduledPosts() {
  return await runDeleteRequest(
    `https://api.${SERVICE_URL}/v1/reddit/posts/all`,
    {}
  );
}
