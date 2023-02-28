import {
  Box,
  Grid,
  GridItem,
  Heading,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
} from "@chakra-ui/react";
import React from "react";
import { Card } from "../../components/Card";
import { setPageTitle } from "../../utils";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { ImportHistoryCard } from "./components/ImportHistoryCard";
import { UploadPostsCard } from "./components/UploadPostsCard";
import { OptionalFieldsTable, RequiredFieldsTable } from "./example-table";

export function BulkImportHomeView() {
  React.useEffect(() => {
    setPageTitle("Import Posts");
  }, []);

  return (
    <Box as="section" py="8" maxW={{ base: "xl", md: "7xl" }} mx="auto">
      <Stack spacing={6}>
        <Grid autoRows={"1fr"} templateColumns={"3fr 2fr"} gap={"10"}>
          <GridItem>
            <Stack height={"100%"} spacing={4}>
              <Heading size={"xs"}>Upload Posts</Heading>
              <UploadPostsCard />
            </Stack>
          </GridItem>
          <GridItem>
            <Stack height={"100%"} spacing="4">
              <HeadingGroup title="Import History" size="xs" />
              <ImportHistoryCard />
            </Stack>
          </GridItem>
        </Grid>
        <Stack spacing="4">
          <HeadingGroup title="Instructions" size="xs" />
          <Card>
            <Tabs variant={"line"}>
              <TabList>
                <Tab>Individual Posts</Tab>
              </TabList>
              <TabPanels>
                <TabPanel>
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
                </TabPanel>
              </TabPanels>
            </Tabs>
          </Card>
        </Stack>
      </Stack>
    </Box>
  );
}
