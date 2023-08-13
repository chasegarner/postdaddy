import { Button, Heading, HStack, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiUpload } from "react-icons/fi";
import { useIsDesktop } from "../../hooks/desktop";

interface Props {
  onUploadClick: () => void;
}

export function NoFilesView(props: Props) {
  const isDesktop = useIsDesktop();
  const { onUploadClick } = props;
  return (
    <Stack
      align="center"
      flex={1}
      height="100%"
      justify="center"
      px="6"
      py="10"
    >
      <Stack spacing={1}>
        <Heading size={isDesktop ? "sm" : "xs"} textAlign="center">
          No Files
        </Heading>
        <Text fontSize={isDesktop ? "lg" : "md"} textAlign="center">
          Upload files to use them in posts.
        </Text>
      </Stack>
      <HStack pt="2">
        <Button
          colorScheme="blue"
          leftIcon={<FiUpload />}
          onClick={onUploadClick}
          size={isDesktop ? "md" : "sm"}
        >
          Upload Files
        </Button>
      </HStack>
    </Stack>
  );
}
