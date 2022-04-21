import {
  Button,
  ButtonProps,
  Stack,
  StackDivider,
  StackProps,
  Text,
} from "@chakra-ui/react";
import * as React from "react";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";

interface Option {
  name: string;
  description: string;
  actionLabel: string;
  buttonColorScheme?: ButtonProps["colorScheme"];
  onClick?: () => void;
}

export function buildOptions(): Option[] {
  return [
    {
      name: "Delete Agent account",
      description:
        "Deletes your account, all content, any teams you own, and all future posts.",
      actionLabel: "Delete account",
      buttonColorScheme: "red",
      onClick: () => alert("Clicked"),
    },
  ];
}

export const DangerZoneSettings = (props: StackProps) => (
  <Stack as="section" spacing="6" {...props}>
    <HeadingGroup
      title="Danger zone"
      description="Irreversible and destructive actions"
      size={"sm"}
    />
    <Card>
      <Stack spacing="5" divider={<StackDivider />}>
        {buildOptions().map((option, id) => (
          <Stack
            key={id}
            justify="space-between"
            alignItems={"center"}
            direction="row"
            spacing="4"
          >
            <Stack spacing="0.5" fontSize="sm">
              <Text color="emphasized" fontWeight="medium">
                {option.name}
              </Text>
              <Text color="muted">{option.description}</Text>
            </Stack>
            <Button
              colorScheme={option.buttonColorScheme ?? "blue"}
              size={"sm"}
              onClick={option.onClick}
            >
              {option.actionLabel}
            </Button>
          </Stack>
        ))}
      </Stack>
    </Card>
  </Stack>
);
