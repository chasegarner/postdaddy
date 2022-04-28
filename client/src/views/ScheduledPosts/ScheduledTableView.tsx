import { Box, Button, Container, Flex, Stack, Text } from "@chakra-ui/react";
import * as React from "react";
import { PostRow } from "../../model/posts";
import { Link } from "react-router-dom";
import { RiAddFill } from "react-icons/ri";
import { Paths } from "../../routes";
import { TableWrapper } from "./TableWrapper";
import { PostTable } from "./PostTable";

interface Props {
  rows: PostRow[] | undefined;
  setIsOpen: (open: boolean) => void;
  setQueuedForDeletion: (toDelete: string) => void;
  onDeleteClick: (post: PostRow) => void;
  onEditClick: (post: PostRow) => void;
}

export const ScheduledTableView = (props: Props) => {
  const alternateContent = (
    <Flex
      direction="column"
      justify={"center"}
      align="center"
      borderWidth="1px"
      borderTop={0}
      borderLeft={0}
      borderRight={0}
      py={4}
      minH={"sm"}
    >
      <Box as="section" py={{ base: "4", md: "8" }}>
        <Container maxW="3xl">
          <Box borderRadius="lg" p={{ base: "4", md: "6" }}>
            <Stack
              direction="column"
              spacing={{ base: "5", md: "6" }}
              justify="space-between"
            >
              <Stack spacing="1">
                <Text fontSize="xl" fontWeight="medium">
                  No posts scheduled...
                </Text>
                <Text fontSize="sm" color="muted">
                  For the current filters at least.
                </Text>
              </Stack>
              <Stack>
                <Button
                  as={Link}
                  to={Paths.CreatePost}
                  colorScheme={"gray"}
                  iconSpacing="1"
                  size={"xs"}
                  variant={"outline"}
                  leftIcon={<RiAddFill fontSize="1.25em" />}
                >
                  {"Add one here..."}
                </Button>
              </Stack>
            </Stack>
          </Box>
        </Container>
      </Box>
    </Flex>
  );

  return (
    <>
      <TableWrapper>
        <PostTable
          dateMode="date"
          showPreview={true}
          onDeleteClick={props.onDeleteClick}
          onEditClick={props.onEditClick}
          posts={props.rows}
          alternateContent={alternateContent}
          condensed={false}
        ></PostTable>
      </TableWrapper>
    </>
  );
};

export default ScheduledTableView;
