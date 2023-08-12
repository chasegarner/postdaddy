import * as React from "react";
import { PostRow } from "../../model/posts";
import {
  Box,
  Button,
  ButtonGroup,
  HStack,
  Stack,
  Text,
  useBreakpointValue,
  useColorModeValue,
} from "@chakra-ui/react";
import { PaginationInfo } from "./NewBaseView";

export type SortOrder = "ascending" | "descending";

interface Props {
  rows: PostRow[] | undefined;
  children: React.ReactNode;
  paginationInfo: PaginationInfo;
}

export const PostTableView = (props: Props) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  return (
    <Box
      bg="bg-surface"
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
      my={{ base: "4", md: "8" }}
    >
      <Stack spacing="5">
        <Box overflowX="auto">{props.children}</Box>
        <Box px={{ base: "4", md: "6" }} pb="5">
          <HStack spacing="3" justify="space-between">
            {!isMobile && props.rows && (
              <Text color="muted" fontSize="sm">
                Showing {props.rows?.length}{" "}
                {props.rows.length === 1 ? "result" : "results"}
              </Text>
            )}
            <ButtonGroup
              spacing="3"
              justifyContent="space-between"
              width={{ base: "full", md: "auto" }}
              variant="secondary"
            >
              {props.paginationInfo.hasMorePages && (
                <Button
                  isLoading={props.paginationInfo.isLoadingNextPage}
                  onClick={() => props.paginationInfo.loadNextPage?.()}
                >
                  Load more
                </Button>
              )}
            </ButtonGroup>
          </HStack>
        </Box>
      </Stack>
    </Box>
  );
};

export default PostTableView;
