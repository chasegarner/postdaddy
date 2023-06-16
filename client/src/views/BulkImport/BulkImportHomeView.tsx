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
import { FaClipboardCheck } from "react-icons/fa";
import { useManagedDrawer } from "../../components/ManagedDrawer";
import { InstructionsList } from "./components/InstructionsList";
import { TemplateDownloadButton } from "./components/TemplateDownloadButton";

export function BulkImportHomeView() {
  const isDesktop = useIsDesktop();
  const { showDrawer } = useManagedDrawer();

  React.useEffect(() => {
    setPageTitle("Import Posts");
  }, []);

  return (
    <Container maxW={"7xl"} my={8}>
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
              <HStack justify={"space-between"} align={"center"}>
                <Heading size={"xs"}>Upload Posts</Heading>
                {!isDesktop && (
                  <Button
                    onClick={() =>
                      showDrawer({
                        title: "How to Use",
                        children: (
                          <Stack spacing={6}>
                            <InstructionsList listStylePostition={"outside"} />
                            <TemplateDownloadButton
                              colorScheme="blue"
                              size="md"
                            />
                          </Stack>
                        ),
                        action: (close) => close(),
                      })
                    }
                    colorScheme="blue"
                    size="xs"
                    leftIcon={<FaClipboardCheck />}
                  >
                    Instructions
                  </Button>
                )}
              </HStack>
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
    </Container>
  );
}
