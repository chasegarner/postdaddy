import { Box, Button, Divider, Stack } from "@chakra-ui/react";
import React from "react";
import { FiDownload } from "react-icons/fi";
import { useSearchParams } from "react-router-dom";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { BulkImportConfirmView } from "./BulkImportConfirmView";
import { BulkImportHomeView } from "./BulkImportHomeView";

export function BulkImportView() {
  const [params, setParams] = useSearchParams();
  const importId = params.get("session");

  return (
    <>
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
        {!importId && (
          <Button size={"sm"} leftIcon={<FiDownload />}>
            Download Template
          </Button>
        )}
      </Stack>
      <Divider mb={4} />
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          {importId === null && (
            <BulkImportHomeView
              onImportUploaded={(sessionId) => {
                params.set("session", sessionId);
                setParams(params, {
                  replace: false,
                });
              }}
            />
          )}
          {importId && (
            <BulkImportConfirmView
              importId={importId}
              returnHome={() => {
                params.delete("session");
                setParams(params);
              }}
            />
          )}
        </Box>
      </Box>
    </>
  );
}
