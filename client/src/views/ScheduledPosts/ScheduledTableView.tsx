import * as React from "react";
import { PostRow } from "../../model/posts";
import { PostTable, SortOrder } from "./PostTable";
import { AlternativeTableContent } from "./AlternativeTableContent";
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
import { PaginationInfo } from "./BaseView";

interface Props {
  rows: PostRow[] | undefined;
  dateSortOrder: SortOrder;
  onDateSortClick?: () => void;
  onDeleteClick?: (post: PostRow) => void;
  onEditClick?: (post: PostRow) => void;
  isPast: boolean;
  paginationInfo: PaginationInfo;
}

export const ScheduledTableView = (props: Props) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  const errorTitle = props.isPast
    ? "No post history..."
    : "No posts scheduled...";
  const errorMessage = "For the current filters at least.";
  const errorButtonText = props.isPast
    ? "Create new post..."
    : "Add one here...";
  return (
    <Box
      bg="bg-surface"
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
      borderRadius={useBreakpointValue({ base: "none", md: "lg" })}
      my={{ base: "4", md: "8" }}
    >
      <Stack spacing="5">
        <Box overflowX="auto">
          <PostTable
            dateMode="date"
            onDateSortClick={props.onDateSortClick}
            dateSortOrder={props.dateSortOrder}
            showPreview={true}
            onDeleteClick={props.onDeleteClick}
            onEditClick={props.onEditClick}
            posts={props.rows}
            alternateContent={
              <AlternativeTableContent
                errorTitle={errorTitle}
                errorMessage={errorMessage}
                errorButtonText={errorButtonText}
              />
            }
            condensed={false}
          ></PostTable>
        </Box>
        <Box px={{ base: "4", md: "6" }} pb="5">
          <HStack spacing="3" justify="space-between">
            {!isMobile && props.rows && (
              <Text color="muted" fontSize="sm">
                Showing {props.rows?.length} results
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

export default ScheduledTableView;
