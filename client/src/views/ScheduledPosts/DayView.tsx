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
  date?: DateTime;
  posts?: PostRow[];
  onNextClick?: (lastDate: DateTime) => void;
  onPreviousClick?: (lastDate: DateTime) => void;
  onDeleteClick: (post: PostRow, index: number) => void;
  onEditClick: (post: PostRow) => void;
}

export function DayView(props: Props) {
  const userLang = navigator.language;
  const userInfo = useUserInfo();
  const use12Hour =
    userInfo.state.userInfo.settings?.use_24_hour_time === false;
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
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
              {props.date?.setLocale(userLang).toLocaleString({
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
                  props.onPreviousClick?.(props.date ?? DateTime.now())
                }
                variant="ghost"
              />
              <IconButton
                aria-label="Next day"
                icon={<FiChevronRight />}
                variant="ghost"
                onClick={() =>
                  props.onNextClick?.(props.date ?? DateTime.now())
                }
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
                        title={data.content.title}
                        contents={data.content.body}
                        showPreview={true}
                        subreddit={data.content.subreddit}
                        accountName={data.account}
                        nsfw={data.content.nsfw}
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
                        hour12: use12Hour,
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
                        index
                      );
                    }
                    if (row.link) {
                      return (
                        <IconButton
                          variant={"ghost"}
                          aria-label="view on Reddit"
                          icon={<FiExternalLink />}
                          onClick={() =>
                            row.link && window.open(row.link, "_blank")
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
            isDisabled={props.date && isInDailyPast(props.date, timezone)}
            marginRight={10}
            size={"sm"}
            colorScheme={"blue"}
            leftIcon={<RiAddFill fontSize="1.25em" />}
            as={Link}
            to={
              Paths.CreatePost +
              `?returnTo=calendar&initialDate=${props.date?.month}-${props.date?.day}`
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
