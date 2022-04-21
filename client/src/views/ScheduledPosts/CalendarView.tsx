import React from "react";
import { Calendar, dateFnsLocalizer, Event } from "react-big-calendar";
import format from "date-fns/format";
import parse from "date-fns/parse";
import startOfWeek from "date-fns/startOfWeek";
import getDay from "date-fns/getDay";
import enUS from "date-fns/locale/en-US";
import { Center, HStack } from "@chakra-ui/react";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { CalendarToolbar } from "./CalendarToolbar";
import { EventImage, EventWrapper } from "./EventImage";
import { PostRow } from "../../model/posts";

const locales = {
  "en-US": enUS,
};

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
});

interface Props {
  posts?: PostRow[];
}

export function CalendarView(props: Props) {
  const eventPropGetter = React.useCallback(
    (event: any, start: Date, end: Date, isSelected: boolean) => ({
      ...(isSelected && {
        style: {
          backgroundColor: "#000",
          width: "20%",
        },
      }),
      ...(event.title.includes("Meeting") && {
        className: "darkGreen",
      }),
    }),
    []
  );

  const transformedPosts: Event[] =
    props.posts === undefined
      ? []
      : props.posts.map((post) => {
          const date = new Date(post.scheduled_date);
          return {
            title: post.contents.title,
            start: date,
            end: date,
            allDay: false,
          };
        });

  return (
    <Center mt={4}>
      <Calendar
        localizer={localizer}
        startAccessor="start"
        endAccessor="end"
        style={{ height: "80vh", width: "100%" }}
        views={["month"]}
        components={{
          toolbar: CalendarToolbar,
          // event: EventImage,
          // eventWrapper: EventWrapper,
        }}
        eventPropGetter={eventPropGetter}
        events={transformedPosts}
      />
    </Center>
  );
}
