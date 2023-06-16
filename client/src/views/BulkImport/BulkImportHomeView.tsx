import {
  Box,
  Divider,
  Grid,
  GridItem,
  Heading,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { Card } from "../../components/Card";
import { PostingWarnings } from "../../components/PostingWarnings";
import { setPageTitle } from "../../utils";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { ImportHistoryCard } from "./components/ImportHistoryCard";
import { UploadPostsCard } from "./components/UploadPostsCard";
import {
  OptionalFieldsList,
  OptionalFieldsTable,
  RequiredFieldsList,
  RequiredFieldsTable,
} from "./example-table";
import { useIsDesktop } from "../../hooks/desktop";

export function BulkImportHomeView() {
  const isDesktop = useIsDesktop();

  React.useEffect(() => {
    setPageTitle("Import Posts");
  }, []);

  return (
    <Box as="section" px={6} py="8" maxW={{ base: "xl", md: "7xl" }} mx="auto">
      <PostingWarnings newPost={true} />
      <HeadingGroup
        title={"Import Posts"}
        description={"Upload posts with a spreadsheet."}
      />
      <Divider mt={5} mb={8} />
      <Stack spacing={8}>
        <Grid
          autoRows={{ base: "inherit", lg: "1fr" }}
          templateColumns={{ base: "1fr", lg: "4fr 2fr" }}
          gap={"10"}
        >
          <GridItem>
            <Stack height={"100%"} spacing={4}>
              <Heading size={"xs"}>Upload Posts</Heading>
              <UploadPostsCard />
            </Stack>
          </GridItem>
          <GridItem>
            <Stack height={{ base: "inherit", lg: "100%" }} spacing="4">
              <HeadingGroup title="Saved Imports" size="xs" />
              <ImportHistoryCard />
            </Stack>
          </GridItem>
        </Grid>
        <Stack spacing="4">
          <HeadingGroup title="Column Information" size="xs" />
          {isDesktop && (
            <Card>
              <Heading size={"xs"} mt={4} mb={5}>
                Required Columns
              </Heading>
              <Box mb={8} overflowX="auto">
                <RequiredFieldsTable />
              </Box>
              <Heading size={"xs"} mt={3} mb={5}>
                Optional Columns
              </Heading>
              <Box overflowX="auto">
                <OptionalFieldsTable />
              </Box>
            </Card>
          )}
          {!isDesktop && (
            <>
              <Card>
                <Text
                  fontSize={"lg"}
                  textAlign={"center"}
                  fontWeight={"semibold"}
                  mb={6}
                >
                  Required Columns
                </Text>
                <RequiredFieldsList />
              </Card>
              <Card>
                <Text
                  fontSize={"lg"}
                  textAlign={"center"}
                  fontWeight={"semibold"}
                  mb={6}
                >
                  Optional Columns
                </Text>
                <OptionalFieldsList />
              </Card>
            </>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}
