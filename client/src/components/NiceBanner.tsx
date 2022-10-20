import {
  Box,
  BoxProps,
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
  boxProps?: BoxProps;
}

export const NiceBanner = (props: Props) => {
  const isMobile = useBreakpointValue({ base: true, md: false });

  return (
    <Box
      bg="bg-accent"
      color="on-accent"
      px={{ base: "4", md: "3" }}
      py={{ base: "4", md: "2.5" }}
      borderRadius="xl"
      {...props.boxProps}
    >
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
      </Stack>
    </Box>
  );
};
