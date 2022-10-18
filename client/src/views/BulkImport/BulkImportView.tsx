import {
  Box,
  Button,
  Center,
  Divider,
  Flex,
  Spinner,
  Stack,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FiDownload } from "react-icons/fi";
import { useSearchParams } from "react-router-dom";
import { getPendingPosts } from "../../api/bulk";
import { showApiError } from "../../context/NotificationContext";
import { useUserInfo } from "../../context/UserInfoContext";
import { PostStub } from "../../model/posts";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { BulkImportConfirmView } from "./BulkImportConfirmView";
import { BulkImportHomeView } from "./BulkImportHomeView";

export function BulkImportView() {
  const [postData, setPostData] = React.useState<PostStub[] | undefined>(
    undefined
  );
  const [postsLoading, setPostsLoading] = React.useState(false);

  const [params, setParams] = useSearchParams();
  const userInfo = useUserInfo();
  const toast = useToast();

  async function loadPosts(sessionId: string) {
    setPostsLoading(true);
    const [success, response] = await getPendingPosts(sessionId);
    if (success) {
      setPostData(response);
    } else {
      showApiError(toast, "Failed to load imported posts.", response);
      params.delete("session");
      setParams(params);
    }
    setPostsLoading(false);
  }

  React.useEffect(() => {
    const session = params.get("session");
    if (!session) {
      setPostData(undefined);
      return;
    }
    loadPosts(session);
  }, [params]);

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
      <Divider mb={4} />
      <Box as="section" py="4">
        <Box maxW={{ base: "xl", md: "7xl" }} mx="auto">
          {postsLoading === false && postData === undefined && (
            <BulkImportHomeView
              onImportUploaded={(sessionId) => {
                params.set("session", sessionId);
                setParams(params, {
                  replace: false,
                });
              }}
            />
          )}
          {(postsLoading === true || postData !== undefined) && (
            <BulkImportConfirmView
              postData={postData}
              onCancel={() => {
                params.delete("session");
                setParams(params);
              }}
            />
          )}
        </Box>
      </Box>
    </Flex>
  );
}
