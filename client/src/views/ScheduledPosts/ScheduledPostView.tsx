import React from "react";
import {
  Button,
  ButtonGroup,
  Divider,
  Flex,
  Heading,
  HStack,
  Stack,
  Text,
} from "@chakra-ui/react";
import { RiAddFill, RiArrowRightDownLine } from "react-icons/ri";
import ScheduledTableView from "./ScheduledTableView";
import { Link } from "react-router-dom";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { Paths } from "../../routes";

function ScheduledPostView() {
  return (
    <Flex direction="column" align="stretch" px={10} py={2}>
      <Stack
        direction={{ base: "column", md: "row" }}
        alignItems={{ base: "flex-start", md: "flex-end" }}
        justify={"space-between"}
        mb={4}
      >
        <HeadingGroup
          title="Scheduled Posts"
          description="See your scheduled posts."
        />
        <ButtonGroup size="sm">
          <Button
            variant="outline"
            iconSpacing="1"
            leftIcon={<RiArrowRightDownLine fontSize="1.25em" />}
          >
            Import from CSV
          </Button>
          <Button
            as={Link}
            to={Paths.CreatePost}
            colorScheme={"blue"}
            iconSpacing="1"
            leftIcon={<RiAddFill fontSize="1.25em" />}
          >
            {"New Post"}
          </Button>
        </ButtonGroup>
      </Stack>
      <Divider mb={6} />
      <ScheduledTableView></ScheduledTableView>
    </Flex>
  );
}

export default ScheduledPostView;
