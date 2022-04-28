import {
  Box,
  Button,
  Container,
  Flex,
  HStack,
  IconButton,
  Select,
  Stack,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import * as React from "react";
import RPTable, { Column } from "../../components/RPTable";
import { Loadable } from "../../loadable";
import { PostData, PostRow } from "../../model/posts";
import { FiEdit, FiRefreshCw, FiTrash2 } from "react-icons/fi";
import { Link } from "react-router-dom";
import { RiAddFill } from "react-icons/ri";
import { RedditAccountSelect } from "../../components/RedditSelect";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../routes";
import { TableWrapper } from "./TableWrapper";
import { PostTable } from "./PostTable";

interface Props {
  rows?: PostRow[];
  setIsOpen: (open: boolean) => void;
  setQueuedForDeletion: (toDelete: string) => void;
  selectedAccount: string | undefined;
  updateSelectedAccount: (s: string | undefined) => void;
  updateContents: (contents: Loadable<PostData>) => void;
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

  const availableSubreddits = Array.from(
    new Set(props.rows?.map((value) => value.contents.subreddit))
  ).sort();

  return (
    <>
      <HStack justifyContent={"space-between"} alignItems={"flex-end"}>
        <Stack width={"100%"}>
          <Text>Reddit Account</Text>
          <RedditAccountSelect
            onChangeCallback={(value) => {
              if (value) {
                props.updateSelectedAccount(value);
              } else {
                props.updateSelectedAccount(undefined);
              }
              props.updateContents({ loading: "uninitalized" });
            }}
            value={props.selectedAccount}
            showAddNewAccount={false}
            selectProps={{
              rounded: "base",
              size: "md",
              placeholder: "All accounts",
              backgroundColor: "bg-surface",
            }}
          />
        </Stack>
        <Stack width={"100%"}>
          <Text>Subreddit</Text>
          <Select
            rounded="base"
            size="md"
            placeholder="All subreddits"
            backgroundColor="bg-surface"
          >
            {availableSubreddits.map((subreddit) => (
              <option key={subreddit}>{`r/${subreddit}`}</option>
            ))}
          </Select>
        </Stack>
        <Stack width={"100%"}>
          <Text>Date Range</Text>
          <Select
            rounded="base"
            size="md"
            placeholder="All posts"
            backgroundColor="bg-surface"
          >
            <option>Today</option>
            <option>This Week</option>
            <option>This Month</option>
          </Select>
        </Stack>
        <HStack>
          <IconButton
            aria-label="Refresh"
            icon={<FiRefreshCw fontSize="1.25rem" />}
          ></IconButton>
        </HStack>
      </HStack>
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
