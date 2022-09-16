import {
  Box,
  Button,
  CloseButton,
  Container,
  Icon,
  IconProps,
  Square,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import * as React from "react";
import { IconType } from "react-icons";
import { FiInfo } from "react-icons/fi";

interface Props {
  title: string;
  children: React.ReactNode;
  icon: IconType;
  action?: () => void;
  actionButtonText?: string;
  closable?: boolean;
}

export const NiceBanner = (props: Props) => {
  const [open, setOpen] = React.useState(true);
  const isMobile = useBreakpointValue({ base: true, md: false });

  if (!open) {
    return null;
  }

  return (
    <Box
      bg="bg-accent"
      color="on-accent"
      px={{ base: "4", md: "3" }}
      py={{ base: "4", md: "2.5" }}
      borderRadius="xl"
    >
      {props.closable && (
        <CloseButton
          display={{ sm: "none" }}
          position="absolute"
          right="2"
          top="2"
          onClick={() => setOpen(false)}
        />
      )}
      <Stack
        direction={{ base: "column", sm: "row" }}
        justify="space-between"
        spacing={{ base: "3", md: "2" }}
        pb="0.5"
      >
        <Stack
          spacing="4"
          direction={{ base: "column", md: "row" }}
          align={{ base: "start", md: "center" }}
        >
          {!isMobile && (
            <Square size="12" bg="bg-accent-subtle" borderRadius="md">
              <Icon as={props.icon} boxSize="6" />
            </Square>
          )}
          <Stack spacing={{ base: "0.5" }} pe={{ base: "4", sm: "0" }}>
            <Text fontWeight="medium">{props.title}</Text>
            <Text color="on-accent-muted">{props.children}</Text>
          </Stack>
        </Stack>
        <Stack
          direction={{ base: "column", sm: "row" }}
          spacing={{ base: "3", sm: "2" }}
          align={{ base: "stretch", sm: "center" }}
        >
          {props.action !== undefined && (
            <Button variant="primary-on-accent" width="full">
              {props.actionButtonText ?? "More info"}
            </Button>
          )}
          {props.closable && (
            <CloseButton
              display={{ base: "none", sm: "inline-flex" }}
              onClick={() => setOpen(false)}
            />
          )}
        </Stack>
      </Stack>
    </Box>
  );
};
