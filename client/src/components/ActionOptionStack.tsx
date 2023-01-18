import {
  Button,
  ButtonProps,
  Stack,
  StackDivider,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";

export interface ActionOption {
  name: string;
  description: string;
  actionLabel: string;
  buttonColorScheme?: ButtonProps["colorScheme"];
  onClick?: () => void;
  implemented: boolean;
  notImplementedTooltip?: string;
}

interface Props {
  actions: ActionOption[];
}

export function ActionOptionStack(props: Props) {
  return (
    <Stack spacing="5" divider={<StackDivider />}>
      {props.actions.map((option, id) => (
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
              label={option.notImplementedTooltip ?? "Not implemented."}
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
  );
}
