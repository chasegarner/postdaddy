import { Stack, StackProps } from "@chakra-ui/react";
import * as React from "react";
import { deleteScheduledPosts } from "../../../api/post";
import {
  ActionOptionStack,
  ActionOption,
} from "../../../components/ActionOptionStack";
import { Card } from "../../../components/Card";
import { runDeleteRequest } from "../../../utils";
import { HeadingGroup } from "../HeadingGroup";

export function buildOptions(): ActionOption[] {
  return [
    // {
    //   name: "Delete all scheduled posts",
    //   description:
    //     "Deletes all currently scheduled posts from the queue. Does not delete content or records of completed posts.",
    //   actionLabel: "Delete posts",
    //   buttonColorScheme: "blue",
    //   onClick: async () => {
    //     const [result, response, code] = await deleteScheduledPosts();
    //     alert(code);
    //   },
    //   implemented: true,
    // },
    {
      name: "Delete PostDaddy account",
      description:
        // "Deletes your account, all content, any teams you own, all scheduled posts, and all data associated with your account.",
        "Deletes your account, all content, all scheduled posts, and all data associated with your account.",
      actionLabel: "Delete account",
      buttonColorScheme: "red",
      onClick: () => alert("Clicked"),
      implemented: false,
      notImplementedTooltip:
        "Automated deletion not yet available. Please use chat or email support@postdaddy.com to request account deletion.",
    },
  ];
}

export function DangerZoneSettings(props: StackProps) {
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        description="Permanently delete account or account data."
        size="xs"
        title="Danger Zone"
      />
      <Card>
        <ActionOptionStack actions={buildOptions()} />
      </Card>
    </Stack>
  );
}
