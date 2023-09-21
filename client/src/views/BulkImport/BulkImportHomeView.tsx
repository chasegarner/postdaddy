import {
  Box,
  Button,
  Container,
  Divider,
  Grid,
  GridItem,
  HStack,
  Heading,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { Card } from "../../components/Card";
import { PostingWarnings } from "../../components/PostingWarnings";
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
import { FaClipboardCheck } from "react-icons/fa";
import { useManagedDrawer } from "../../components/ManagedDrawer";
import { InstructionsList } from "./components/InstructionsList";
import { TemplateDownloadButton } from "./components/TemplateDownloadButton";
import { setPageTitle } from "../../utilities/title";

export function BulkImportHomeView() {
  const isDesktop = useIsDesktop();
  const { showDrawer } = useManagedDrawer();

  React.useEffect(() => {
    setPageTitle("Import Posts");
  }, []);

  return (
    <Container maxW="7xl" my={8}>
      <PostingWarnings newPost />
      <HStack justify="space-between">
        <HeadingGroup
          description="Upload posts with a spreadsheet."
          title="Import Posts"
        />
        {!isDesktop && (
          <Button
            colorScheme="blue"
            leftIcon={<FaClipboardCheck />}
            onClick={() =>
              showDrawer({
                title: "How to Use",
                children: (
                  <Stack spacing={6}>
                    <InstructionsList listStylePostition="outside" />
                    <TemplateDownloadButton colorScheme="blue" size="md" />
                  </Stack>
                ),
                action: (close) => close(),
              })
            }
            size="xs"
          >
            Help + Template
          </Button>
        )}
      </HStack>
      <Divider mb={8} mt={5} />
      <Stack spacing={8}>
        <Grid
          autoRows={{ base: "inherit", lg: "1fr" }}
          gap="10"
          templateColumns={{ base: "1fr", lg: "4fr 2fr" }}
        >
          <GridItem>
            <Stack height="100%" spacing={4}>
              <Heading fontSize={isDesktop ? undefined : "xl"} size="xs">
                Upload Posts
              </Heading>
              <UploadPostsCard />
            </Stack>
          </GridItem>
          <GridItem>
            <Stack height={{ base: "inherit", lg: "100%" }} spacing="4">
              <Heading fontSize={isDesktop ? undefined : "xl"} size="xs">
                Saved Imports
              </Heading>
              <ImportHistoryCard />
            </Stack>
          </GridItem>
        </Grid>
        <Stack spacing="4">
          <Heading fontSize={isDesktop ? undefined : "xl"} size="xs">
            Column Instructions
          </Heading>
          {isDesktop && (
            <Card>
              <Heading fontSize="xl" mb={5} mt={4} size="xs">
                Required Columns
              </Heading>
              <Box mb={8} overflowX="auto">
                <RequiredFieldsTable />
              </Box>
              <Heading fontSize="xl" mb={5} mt={3} size="xs">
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
                  fontFamily="heading"
                  fontSize="lg"
                  fontWeight="semibold"
                  mb={3}
                >
                  Required Columns
                </Text>
                <RequiredFieldsList />
              </Card>
              <Card>
                <Text
                  fontFamily="heading"
                  fontSize="lg"
                  fontWeight="semibold"
                  mb={3}
                >
                  Optional Columns
                </Text>
                <OptionalFieldsList />
              </Card>
            </>
          )}
        </Stack>
      </Stack>
    </Container>
  );
}
