import {
  Button,
  ButtonProps,
  Stack,
  StackDivider,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../hooks/desktop";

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
  const isDesktop = useIsDesktop();

  return (
    <Stack divider={<StackDivider />} spacing="5">
      {props.actions.map((option, id) => (
        <Stack
          alignItems={isDesktop ? "center" : "stretch"}
          direction={isDesktop ? "row" : "column"}
          justify="space-between"
          key={option.name}
          spacing={{ base: "4", md: "16" }}
        >
          <Stack fontSize="sm" spacing="0.5">
            <Text color="emphasized" fontWeight="medium">
              {option.name}
            </Text>
            <Text color="muted">{option.description}</Text>
          </Stack>
          {!option.implemented && (
            <Tooltip
              fontSize="sm"
              hasArrow
              label={option.notImplementedTooltip ?? "Not implemented."}
              mt="1"
              shouldWrapChildren
            >
              <span>
                <Button
                  colorScheme={option.buttonColorScheme ?? "blue"}
                  isDisabled
                  minWidth={40}
                  onClick={option.onClick}
                  size="sm"
                  width="100%"
                >
                  {option.actionLabel}
                </Button>
              </span>
            </Tooltip>
          )}
          {option.implemented && (
            <Button
              colorScheme={option.buttonColorScheme ?? "blue"}
              minWidth={40}
              onClick={option.onClick}
              size="sm"
              width="100%"
            >
              {option.actionLabel}
            </Button>
          )}
        </Stack>
      ))}
    </Stack>
  );
}
