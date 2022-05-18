import React from "react";
import { Flex, Stack, useDisclosure } from "@chakra-ui/react";
import { CalendarToolbar } from "./CalendarToolbar";
import { PostRow } from "../../model/posts";
import { DayView } from "./DayView";
import {
  DateRange,
  getMonthDateRange,
  offsetDateByDays,
} from "../../utilities/date";
import {
  MonthlyBody,
  MonthlyDay,
  MonthlyCalendar,
} from "@zach.codes/react-calendar";

import "@zach.codes/react-calendar/dist/calendar-tailwind-no-reset.css";
import { ContentPreview, ContentType } from "../../components/ContentPreview";
import { useUserInfo } from "../../context/UserInfoContext";
import { DateTime } from "luxon";

interface Event {
  date: Date;
  row: PostRow;
}

interface Props {
  posts?: PostRow[];
  onDeleteClick: (post: PostRow) => void;
  onEditClick: (post: PostRow) => void;
  updateDateRange: (range: DateRange | undefined) => void;
}

export function CalendarMainView(props: Props) {
  const userInfo = useUserInfo();
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;

  let [currentMonth, setCurrentMonth] = React.useState<DateTime>(
    DateTime.now().startOf("month").setZone(timezone)
  );

  const dayViewDisclosure = useDisclosure();
  const [selectedDate, setSelectedDate] = React.useState<DateTime | undefined>(
    undefined
  );

  // TODO: Timezone transform
  const transformedPosts: Event[] =
    props.posts === undefined
      ? []
      : props.posts.map((post) => {
          console.log(timezone);
          const date = DateTime.fromISO(post.scheduled_date)
            .setZone(timezone)
            .setZone("local", { keepLocalTime: true })
            .toJSDate();
          console.log(date);
          return {
            date: date,
            row: post,
          };
        });

  React.useEffect(() => {
    props.updateDateRange(getMonthDateRange(currentMonth, timezone));
  }, [currentMonth]);

  return (
    <>
      <Stack mt={6}>
        <MonthlyCalendar
          currentMonth={currentMonth.toJSDate()}
          onCurrentMonthChange={(date) =>
            setCurrentMonth(DateTime.fromJSDate(date))
          }
        >
          <CalendarToolbar />
          <MonthlyBody events={transformedPosts}>
            <MonthlyDay<Event>
              renderDay={(data) => (
                <Flex
                  mt={2}
                  direction={"row"}
                  onClick={() => {
                    dayViewDisclosure.onOpen();
                    if (data.length > 0) {
                      setSelectedDate(
                        DateTime.fromJSDate(
                          data[0]?.date ?? new Date()
                        ).setZone(timezone)
                      );
                    }
                  }}
                >
                  {data.map((item, index) => (
                    <ContentPreview
                      nsfw={item.row.contents.nsfw}
                      content={
                        item.row.contents.link ??
                        item.row.contents.content ??
                        ""
                      }
                      initialContentType={
                        item.row.contents.content === null
                          ? ContentType.Image
                          : ContentType.Text
                      }
                      onClick={() => props.onEditClick(item.row)}
                    ></ContentPreview>
                  ))}
                </Flex>
              )}
            />
          </MonthlyBody>
        </MonthlyCalendar>
      </Stack>
      <DayView
        isOpen={dayViewDisclosure.isOpen}
        onClose={dayViewDisclosure.onClose}
        posts={props.posts?.filter(
          (row) =>
            DateTime.fromISO(row.scheduled_date).setZone(timezone).day ===
            selectedDate?.day
        )}
        date={selectedDate}
        onNextClick={(lastDate) => {
          const newDate = offsetDateByDays(lastDate, 1);
          if (newDate.month !== lastDate.month) {
            setCurrentMonth(newDate.startOf("month"));
          }
          setSelectedDate(newDate);
        }}
        onPreviousClick={(lastDate) => {
          const newDate = offsetDateByDays(lastDate, -1);
          if (newDate.month !== lastDate.month) {
            setCurrentMonth(newDate.startOf("month"));
          }
          setSelectedDate(newDate);
        }}
        onDeleteClick={props.onDeleteClick}
        onEditClick={props.onEditClick}
      />
    </>
  );
}
