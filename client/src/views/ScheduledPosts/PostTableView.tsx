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

export function PostTableView(props: Props) {
  const isMobile = useBreakpointValue({ base: true, md: false });
  return (
    <Box
      bg="bg-surface"
      borderRadius={useBreakpointValue(
        { base: "none", md: "lg" },
        { ssr: false },
      )}
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      my={{ base: "4", md: "8" }}
    >
      <Stack spacing="5">
        <Box overflowX="auto">{props.children}</Box>
        <Box pb="5" px={{ base: "4", md: "6" }}>
          <HStack justify="space-between" spacing="3">
            {!isMobile && props.rows && (
              <Text color="muted" fontSize="sm">
                Showing {props.rows?.length}{" "}
                {props.rows.length === 1 ? "result" : "results"}
              </Text>
            )}
            <ButtonGroup
              justifyContent="space-between"
              spacing="3"
              variant="secondary"
              width={{ base: "full", md: "auto" }}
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
}

export default PostTableView;
