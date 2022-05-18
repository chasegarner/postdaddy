import React from "react";
import { startOfMonth } from "date-fns";
import enUS from "date-fns/locale/en-US";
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

const locales = {
  "en-US": enUS,
};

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
  let [currentMonth, setCurrentMonth] = React.useState<Date>(
    startOfMonth(new Date())
  );

  const dayViewDisclosure = useDisclosure();
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(
    undefined
  );

  const userInfo = useUserInfo();
  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;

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
          currentMonth={currentMonth}
          onCurrentMonthChange={(date) => setCurrentMonth(date)}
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
                      setSelectedDate(data[0]?.date);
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
            new Date(row.scheduled_date).getDate() === selectedDate?.getDate()
        )}
        date={selectedDate}
        onNextClick={(lastDate) => {
          const newDate = offsetDateByDays(lastDate, 1);
          if (newDate.getMonth() !== lastDate.getMonth()) {
            setCurrentMonth(startOfMonth(newDate));
          }
          setSelectedDate(newDate);
        }}
        onPreviousClick={(lastDate) => {
          const newDate = offsetDateByDays(lastDate, -1);
          if (newDate.getMonth() !== lastDate.getMonth()) {
            setCurrentMonth(startOfMonth(newDate));
          }
          setSelectedDate(newDate);
        }}
        onDeleteClick={props.onDeleteClick}
        onEditClick={props.onEditClick}
      />
    </>
  );
}
