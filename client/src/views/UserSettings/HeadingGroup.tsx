import {
  Heading,
  HeadingProps,
  Stack,
  StackProps,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import * as React from "react";

interface HeadingGroupProps extends StackProps {
  title: string;
  description?: string;
  size?: HeadingProps["size"];
}

export const HeadingGroup = (props: HeadingGroupProps) => {
  const { title, description, size, ...stackProps } = props;
  return (
    <Stack spacing="1" {...stackProps}>
      <Heading size={size ?? "md"} fontWeight="semibold">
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
