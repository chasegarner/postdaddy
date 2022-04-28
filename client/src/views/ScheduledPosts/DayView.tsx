import {
  Box,
  Button,
  Center,
  Divider,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  Flex,
  Heading,
  HStack,
  IconButton,
  Text,
} from "@chakra-ui/react";
import React from "react";
import {
  FiArrowLeft,
  FiArrowRight,
  FiChevronLeft,
  FiChevronRight,
} from "react-icons/fi";
import { RiAddFill } from "react-icons/ri";
import { PostRow } from "../../model/posts";
import { PostTable } from "./PostTable";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  date?: Date;
  posts?: PostRow[];
  onDeleteClick: (post: PostRow) => void;
  onEditClick: (post: PostRow) => void;
}

export function DayView(props: Props) {
  const userLang = navigator.language;
  return (
    <Drawer
      isOpen={props.isOpen}
      placement="right"
      onClose={props.onClose}
      size={"lg"}
      // finalFocusRef={btnRef}
    >
      <DrawerOverlay />
      <DrawerContent>
        <DrawerCloseButton />
        <DrawerHeader>
          <HStack mb={4}>
            <Heading size={"xs"}>
              {props.date?.toLocaleDateString(userLang, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </Heading>
            <IconButton
              aria-label="Previous day"
              icon={<FiChevronLeft />}
              onClick={() => alert("should set date")}
              variant="ghost"
            />
            <IconButton
              aria-label="Next day"
              icon={<FiChevronRight />}
              variant="ghost"
              onClick={() => alert("should set date")}
            />
          </HStack>
          <Divider mt={2} />
        </DrawerHeader>

        <DrawerBody>
          <Box overflowX="auto">
            <PostTable
              posts={props.posts}
              showPreview={true}
              dateMode="time"
              onDeleteClick={props.onDeleteClick}
              onEditClick={props.onEditClick}
              condensed={true}
              alternateContent={<Center>No posts scheduled.</Center>}
            ></PostTable>
          </Box>
          <Button
            marginRight={10}
            size={"sm"}
            colorScheme={"blue"}
            leftIcon={<RiAddFill fontSize="1.25em" />}
          >
            Schedule new post
          </Button>
          <Flex justifyContent={"flex-end"}></Flex>
        </DrawerBody>

        <DrawerFooter>
          <Text>Timezone is America/Phoenix...</Text>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
