import { Box, Button, Divider, Flex, Stack, useToast } from "@chakra-ui/react";
import React from "react";
import { FiDownload } from "react-icons/fi";
import { CsvDropzone } from "../../components/CsvDropzone";
import { useUserInfo } from "../../context/UserInfoContext";
import { HeadingGroup } from "../UserSettings/HeadingGroup";

interface Props {
  children: React.ReactNode;
}

export function BulkImportView(props: Props) {
  const userInfo = useUserInfo();

  const toast = useToast();
  return (
    <Flex direction="column" align="stretch" px={10} py={2}>
      <Stack
        direction={{ base: "column", md: "row" }}
        alignItems={{ base: "flex-start", md: "flex-end" }}
        justify={"space-between"}
        mb={4}
      >
        <HeadingGroup
          title="Bulk Scheduler"
          description="Import posts in bulk with a spreadsheet."
        />
        <Button size={"sm"} leftIcon={<FiDownload />}>
          Download Template
        </Button>
      </Stack>
      <Divider mb={6} />
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          {props.children}
        </Box>
      </Box>
    </Flex>
  );
}
