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

export const HeadingGroup = (props: HeadingGroupProps) => {
  const isDesktop = useIsDesktop();
  const { title, description, size, ...stackProps } = props;

  if (!isDesktop) {
    return (
      <Heading size={size ?? "xs"} fontWeight="semibold">
        {title}
      </Heading>
    );
  }

  return (
    <Stack spacing="1" {...stackProps}>
      <Heading size={size ?? "sm"} fontWeight="semibold">
        {title}
      </Heading>
      {props.description && (
        <Text color={useColorModeValue("gray.600", "gray.400")}>
          {description}
        </Text>
      )}
    </Stack>
  );
};
