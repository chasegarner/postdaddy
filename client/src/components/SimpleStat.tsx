import {
  Box,
  Heading,
  Stack,
  Text,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";

interface Props {
  label: string;
  value: string;
}
export function SimpleStat(props: Props) {
  const { label, value, ...boxProps } = props;
  return (
    <Box
      bg="bg-surface"
      borderRadius="lg"
      boxShadow={useColorModeValue("sm", "sm-dark")}
      px={{ base: "4", md: "6" }}
      py={{ base: "5", md: "6" }}
      {...boxProps}
    >
      <Stack>
        <Text color="muted" fontSize="sm">
          {label}
        </Text>
        <Heading
          size={useBreakpointValue({ base: "sm", md: "md" }, { ssr: false })}
        >
          {value}
        </Heading>
      </Stack>
    </Box>
  );
}
