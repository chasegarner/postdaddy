import React from "react";
import {
  Button,
  ButtonGroup,
  Divider,
  Flex,
  Heading,
  HStack,
  Text,
} from "@chakra-ui/react";
import { RiAddFill } from "react-icons/ri";
import ScheduledTableView from "./ScheduledTableView";
import { Link } from "react-router-dom";

function ScheduledPostView() {
  return (
    <Flex direction="column" align="stretch" px={10} py={2}>
      <HStack justify={"space-between"}>
        <Flex direction="column" align="stretch">
          <Heading size={"lg"} mb={1} isTruncated={true}>
            {"Scheduled Posts"}
          </Heading>
          <Text mb={4}>{"See your scheduled posts."}</Text>
        </Flex>
        <ButtonGroup size="sm">
          {/* <Button
            variant="outline"
            iconSpacing="1"
            leftIcon={<RiArrowRightDownLine fontSize="1.25em" />}
          >
            Import from CSV
          </Button> */}
          <Button
            as={Link}
            to={"/create-post"}
            colorScheme={"blue"}
            iconSpacing="1"
            leftIcon={<RiAddFill fontSize="1.25em" />}
          >
            {"New Post"}
          </Button>
        </ButtonGroup>
      </HStack>
      <Divider mb={6} />
      <ScheduledTableView></ScheduledTableView>
    </Flex>
  );
}

export default ScheduledPostView;
