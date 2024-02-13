import { Stack, StackProps } from "@chakra-ui/react";
import * as React from "react";
import {
  ActionOptionStack,
  ActionOption,
} from "../../../../components/ActionOptionStack";
import { Card } from "../../../../components/Card";
import { HeadingGroup } from "../../HeadingGroup";
import { useActionModal } from "../../../../components/ActionDialog";
import { DeleteAllScheduledPostsModal } from "./DeleteAllScheduledPostsModal";

export function buildOptions(
  pushModal: ReturnType<typeof useActionModal>["pushModal"],
): ActionOption[] {
  return [
    {
      name: "Delete all scheduled posts",
      description:
        "Deletes all currently scheduled posts from the queue. Does not delete completed or failed posts.",
      actionLabel: "Delete posts",
      buttonColorScheme: "red",
      onClick: () => pushModal(DeleteAllScheduledPostsModal, {}),
      implemented: true,
    },
    // {
    //   name: "Delete all files",
    //   description: "Deletes all of your files on the \"My Content\" page.",
    //   actionLabel: "Delete files",
    //   buttonColorScheme: "red",
    //   onClick: () => {},
    //   implemented: true
    // },
    {
      name: "Delete PostDaddy account",
      description:
        // "Deletes your account, all content, any teams you own, all scheduled posts, and all data associated with your account.",
        "Deletes your account, all content, all scheduled posts, and all data associated with your account.",
      actionLabel: "Delete account",
      buttonColorScheme: "red",
      onClick: () => {},
      implemented: false,
      notImplementedTooltip:
        "Automated account deletion is not available yet. Please use chat or email support@postdaddy.com to request account deletion.",
    },
  ];
}

export function DangerZoneSettings(props: StackProps) {
  const { pushModal } = useActionModal();
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        description="Permanently delete account or account data."
        size="xs"
        title="Danger Zone"
      />
      <Card>
        <ActionOptionStack actions={buildOptions(pushModal)} />
      </Card>
    </Stack>
  );
}
