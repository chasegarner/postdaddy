import {
  Heading,
  HeadingProps,
  Stack,
  StackProps,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";
import { useIsDesktop } from "../../hooks/desktop";

interface HeadingGroupProps extends StackProps {
  title: string;
  description?: string;
  size?: HeadingProps["size"];
}

export function HeadingGroup(props: HeadingGroupProps) {
  const isDesktop = useIsDesktop();
  const { title, description, size, ...stackProps } = props;

  const descriptionTextColor = useColorModeValue("gray.600", "gray.400");

  if (!isDesktop) {
    return (
      <Heading fontWeight="semibold" size={size ?? "xs"}>
        {title}
      </Heading>
    );
  }

  return (
    <Stack spacing="1" {...stackProps}>
      <Heading fontWeight="semibold" size={size ?? "sm"}>
        {title}
      </Heading>
      {description && <Text color={descriptionTextColor}>{description}</Text>}
    </Stack>
  );
}
