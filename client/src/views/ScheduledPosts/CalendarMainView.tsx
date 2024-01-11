import React from "react";
import { Flex, Stack, useDisclosure } from "@chakra-ui/react";
import { CalendarToolbar } from "./CalendarToolbar";
import { PostRow } from "../../model/posts";
import { DayView } from "./DayView";
import { offsetDateByDays } from "../../utilities/date";
import {
  MonthlyBody,
  MonthlyDay,
  MonthlyCalendar,
} from "@zach.codes/react-calendar";

import "../../calendar.css";
import { DateTime } from "luxon";
import { PostPreview } from "./PostPreview";

interface Event {
  date: Date;
  row: PostRow;
}

interface Props {
  posts?: PostRow[];
  onDeleteClick: (post: PostRow, index: number) => void;
  onEditClick: (post: PostRow) => void;
  currentMonth: DateTime;
  setCurrentMonth: (dt: DateTime) => void;
  timezone: string | undefined;
}

export function CalendarMainView(props: Props) {
  const {
    currentMonth,
    setCurrentMonth,
    posts,
    onDeleteClick,
    onEditClick,
    timezone,
  } = props;

  const dayViewDisclosure = useDisclosure();
  const [selectedDate, setSelectedDate] = React.useState<DateTime | undefined>(
    undefined,
  );

  // TODO (PD-19): Timezone transform
  const transformedPosts: Event[] =
    posts === undefined
      ? []
      : posts.map((post) => {
          const date = DateTime.fromISO(post.date_scheduled)
            .setZone(timezone)
            .setZone("local", { keepLocalTime: true })
            .toJSDate();
          return {
            date,
            row: post,
          };
        });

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
                  direction="row"
                  mt={2}
                  onClick={() => {
                    dayViewDisclosure.onOpen();
                    if (data.length > 0) {
                      setSelectedDate(
                        DateTime.fromJSDate(
                          data[0]?.date ?? new Date(),
                        ).setZone(timezone),
                      );
                    }
                  }}
                >
                  {data.map((item) => (
                    <PostPreview
                      contents={item.row.content.body}
                      key={item.row.id}
                      nsfw={item.row.content.nsfw}
                      showPreview
                      title={item.row.content.title}
                      maxWidth="xs"
                    />
                  ))}
                </Flex>
              )}
            />
          </MonthlyBody>
        </MonthlyCalendar>
      </Stack>
      <DayView
        date={selectedDate}
        isOpen={dayViewDisclosure.isOpen}
        onClose={dayViewDisclosure.onClose}
        onDeleteClick={onDeleteClick}
        onEditClick={onEditClick}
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
        posts={posts?.filter(
          (row) =>
            DateTime.fromISO(row.date_scheduled).setZone(timezone).day ===
            selectedDate?.day,
        )}
      />
    </>
  );
}
