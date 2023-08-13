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
import { DateTime } from "luxon";
import React from "react";
import {
  FiChevronLeft,
  FiChevronRight,
  FiExternalLink,
  FiX,
} from "react-icons/fi";
import { RiAddFill } from "react-icons/ri";
import { Link } from "react-router-dom";
import { useDatePreferences } from "../../context/UserInfoContext";
import { PostRow } from "../../model/posts";
import { Paths } from "../../routes";
import { isInDailyPast } from "../../utilities/date";
import { generateEndButtons } from "./common";
import { PostPreview } from "./PostPreview";
import { PostTable } from "./PostTable";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  date?: DateTime;
  posts?: PostRow[];
  onNextClick?: (lastDate: DateTime) => void;
  onPreviousClick?: (lastDate: DateTime) => void;
  onDeleteClick: (post: PostRow, index: number) => void;
  onEditClick: (post: PostRow) => void;
}

export function DayView(props: Props) {
  const userLang = navigator.language;
  const { timezone, use24HourTime } = useDatePreferences();
  return (
    <Drawer
      isOpen={props.isOpen}
      onClose={props.onClose}
      placement="right"
      size="lg"
      // finalFocusRef={btnRef}
    >
      <DrawerOverlay />
      <DrawerContent>
        <DrawerHeader>
          <HStack justify="space-between" mb={4}>
            <Heading size="xs">
              {props.date?.setLocale(userLang).toLocaleString({
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </Heading>
            <HStack>
              <Button variant="ghost">Today</Button>
              <IconButton
                aria-label="Previous day"
                icon={<FiChevronLeft />}
                onClick={() =>
                  props.onPreviousClick?.(props.date ?? DateTime.now())
                }
                variant="ghost"
              />
              <IconButton
                aria-label="Next day"
                icon={<FiChevronRight />}
                onClick={() =>
                  props.onNextClick?.(props.date ?? DateTime.now())
                }
                variant="ghost"
              />
              <IconButton
                aria-label="Close"
                icon={<FiX />}
                onClick={props.onClose}
                variant="ghost"
              />
            </HStack>
          </HStack>
          <Divider mt={2} />
        </DrawerHeader>

        <DrawerBody>
          <Box overflowX="auto">
            <PostTable
              alternateContent={<Center>No posts scheduled.</Center>}
              columns={[
                {
                  header: "Post",
                  accessor: "content",
                  transformer: (data: PostRow) => {
                    return (
                      <PostPreview
                        accountName={data.account}
                        contents={data.content.body}
                        nsfw={data.content.nsfw}
                        showPreview={true}
                        subreddit={data.content.subreddit}
                        title={data.content.title}
                      />
                    );
                  },
                },
                {
                  header: "Time",
                  accessor: "scheduled_date",
                  transformer: (row: PostRow) => {
                    const date = row.date_scheduled;
                    const userLang = navigator.language;
                    return DateTime.fromISO(date)
                      .setZone(timezone)
                      .setLocale(userLang)
                      .toLocaleString({
                        hour: "numeric",
                        minute: "numeric",
                        hour12: !use24HourTime,
                      });
                  },
                },
                {
                  header: "",
                  transformer: (row, index) => {
                    if (row.lifecycle === "scheduled") {
                      return generateEndButtons(
                        props.onEditClick,
                        props.onDeleteClick,
                        row,
                        index,
                      );
                    }
                    if (row.link) {
                      return (
                        <IconButton
                          aria-label="view on Reddit"
                          icon={<FiExternalLink />}
                          onClick={() =>
                            row.link && window.open(row.link, "_blank")
                          }
                          variant="ghost"
                        />
                      );
                    }
                    return null;
                  },
                },
              ]}
              posts={props.posts}
            />
          </Box>
          <Button
            as={Link}
            colorScheme="blue"
            isDisabled={props.date && isInDailyPast(props.date, timezone)}
            leftIcon={<RiAddFill fontSize="1.25em" />}
            marginRight={10}
            size="sm"
            to={`${Paths.CreatePost}?initialDate=${props.date?.month}-${props.date?.day}`}
          >
            Schedule new post
          </Button>
          <Flex justifyContent="flex-end" />
        </DrawerBody>

        <DrawerFooter>
          <Text>Timezone is America/Phoenix...</Text>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
