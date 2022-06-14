import {
  Button,
  ButtonProps,
  Stack,
  StackDivider,
  StackProps,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import * as React from "react";
import { Card } from "../../components/Card";
import { runDeleteRequest } from "../../utils";
import { HeadingGroup } from "./HeadingGroup";

interface Option {
  name: string;
  description: string;
  actionLabel: string;
  buttonColorScheme?: ButtonProps["colorScheme"];
  onClick?: () => void;
  implemented: boolean;
}

export function buildOptions(): Option[] {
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
      <Stack spacing="5" divider={<StackDivider />}>
        {buildOptions().map((option, id) => (
          <Stack
            key={id}
            justify="space-between"
            alignItems={"center"}
            direction="row"
            spacing={{ base: "8", md: "12", xl: "16" }}
          >
            <Stack spacing="0.5" fontSize="sm">
              <Text color="emphasized" fontWeight="medium">
                {option.name}
              </Text>
              <Text color="muted">{option.description}</Text>
            </Stack>
            {!option.implemented && (
              <Tooltip
                hasArrow={true}
                label="Not implemented."
                fontSize="sm"
                shouldWrapChildren
                mt="1"
              >
                <Button
                  minWidth={40}
                  colorScheme={option.buttonColorScheme ?? "blue"}
                  size={"sm"}
                  onClick={option.onClick}
                  isDisabled={true}
                >
                  {option.actionLabel}
                </Button>
              </Tooltip>
            )}
            {option.implemented && (
              <Button
                minWidth={40}
                colorScheme={option.buttonColorScheme ?? "blue"}
                size={"sm"}
                onClick={option.onClick}
              >
                {option.actionLabel}
              </Button>
            )}
          </Stack>
        ))}
      </Stack>
    </Card>
  </Stack>
);

async function deleteScheduledPosts() {
  return await runDeleteRequest(
    `https://api.${SERVICE_URL}/v1/reddit/posts/all`,
    {}
  );
}
