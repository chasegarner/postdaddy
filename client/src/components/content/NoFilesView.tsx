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
      py="10"
      px="6"
      flex={1}
      height="100%"
      justify="center"
      align="center"
    >
      <Stack spacing={1}>
        <Heading size={isDesktop ? "sm" : "xs"} textAlign={"center"}>
          No Files
        </Heading>
        <Text fontSize={isDesktop ? "lg" : "md"} textAlign={"center"}>
          Upload files to use them in posts.
        </Text>
      </Stack>
      <HStack pt="2">
        <Button
          size={isDesktop ? "md" : "sm"}
          leftIcon={<FiUpload />}
          onClick={onUploadClick}
          colorScheme="blue"
        >
          Upload Files
        </Button>
      </HStack>
    </Stack>
  );
}
