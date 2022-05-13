import {
  Box,
  Button,
  Center,
  Divider,
  Drawer,
  DrawerBody,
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
  FiChevronLeft,
  FiChevronRight,
  FiExternalLink,
  FiX,
} from "react-icons/fi";
import { RiAddFill } from "react-icons/ri";
import { Link, useNavigate } from "react-router-dom";
import { useUserInfo } from "../../context/UserInfoContext";
import { PostRow } from "../../model/posts";
import { Paths } from "../../routes";
import { isInDailyPast } from "../../utilities/date";
import { generateEndButtons } from "./common";
import { PostPreview } from "./PostPreview";
import { PostTable } from "./PostTable";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  date?: Date;
  posts?: PostRow[];
  onNextClick?: (lastDate: Date) => void;
  onPreviousClick?: (lastDate: Date) => void;
  onDeleteClick: (post: PostRow) => void;
  onEditClick: (post: PostRow) => void;
}

export function DayView(props: Props) {
  const userLang = navigator.language;
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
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
        <DrawerHeader>
          <HStack justify={"space-between"} mb={4}>
            <Heading size={"xs"}>
              {props.date?.toLocaleDateString(userLang, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </Heading>
            <HStack>
              <Button variant={"ghost"}>Today</Button>
              <IconButton
                aria-label="Previous day"
                icon={<FiChevronLeft />}
                onClick={() =>
                  props.onPreviousClick?.(props.date ?? new Date())
                }
                variant="ghost"
              />
              <IconButton
                aria-label="Next day"
                icon={<FiChevronRight />}
                variant="ghost"
                onClick={() => props.onNextClick?.(props.date ?? new Date())}
              />
              <IconButton
                aria-label="Close"
                icon={<FiX />}
                variant="ghost"
                onClick={props.onClose}
              />
            </HStack>
          </HStack>
          <Divider mt={2} />
        </DrawerHeader>

        <DrawerBody>
          <Box overflowX="auto">
            <PostTable
              columns={[
                {
                  header: "Post",
                  accessor: "content",
                  transformer: (data: PostRow) => {
                    return (
                      <PostPreview
                        title={data.contents.title}
                        link={data.contents.link}
                        excerpt={data.contents.content}
                        showPreview={true}
                        subreddit={data.contents.subreddit}
                        accountName={data.account}
                        nsfw={data.contents.nsfw}
                      />
                    );
                  },
                },
                {
                  header: "Time",
                  accessor: "scheduled_date",
                  transformer: (row: PostRow) => {
                    const date = row.scheduled_date;
                    const userLang = navigator.language;
                    return new Date(date).toLocaleTimeString(userLang, {
                      hour: "numeric",
                      minute: "numeric",
                      hour12: use12Hour,
                    });
                  },
                },
                {
                  header: "",
                  transformer: (row) => {
                    if (row.lifecycle === "scheduled") {
                      return generateEndButtons(
                        props.onEditClick,
                        props.onDeleteClick,
                        row
                      );
                    }
                    if (row.url) {
                      return (
                        <IconButton
                          variant={"ghost"}
                          aria-label="view on Reddit"
                          icon={<FiExternalLink />}
                          onClick={() =>
                            row.url && window.open(row.url, "_blank")
                          }
                        />
                      );
                    }
                    return null;
                  },
                },
              ]}
              posts={props.posts}
              // showPreview={true}
              // dateMode="time"
              // onDeleteClick={props.onDeleteClick}
              // onEditClick={props.onEditClick}
              // condensed={true}
              alternateContent={<Center>No posts scheduled.</Center>}
            ></PostTable>
          </Box>
          <Button
            isDisabled={props.date && isInDailyPast(props.date)}
            marginRight={10}
            size={"sm"}
            colorScheme={"blue"}
            leftIcon={<RiAddFill fontSize="1.25em" />}
            as={Link}
            to={
              Paths.CreatePost +
              `?returnTo=calendar&initialDate=${props.date?.getMonth()}-${props.date?.getDate()}`
            }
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
