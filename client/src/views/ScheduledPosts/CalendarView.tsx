import React from "react";
import { Calendar, dateFnsLocalizer, Event } from "react-big-calendar";
import format from "date-fns/format";
import parse from "date-fns/parse";
import startOfWeek from "date-fns/startOfWeek";
import getDay from "date-fns/getDay";
import enUS from "date-fns/locale/en-US";
import { Center, HStack, useDisclosure } from "@chakra-ui/react";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { CalendarToolbar } from "./CalendarToolbar";
import { EventImage, EventWrapper } from "./EventImage";
import { PostRow } from "../../model/posts";
import { DayView } from "./DayView";
import { offsetDateByDays } from "../../utilities/date";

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
  onDeleteClick: (post: PostRow) => void;
  onEditClick: (post: PostRow) => void;
}

export function CalendarView(props: Props) {
  const dayViewDisclosure = useDisclosure();
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(
    undefined
  );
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
    <>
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
          // eventPropGetter={eventPropGetter}
          events={transformedPosts}
          onSelectEvent={(e) => {
            alert(e.start);
          }}
          onSelectSlot={(info) => {
            setSelectedDate(info.start);
            dayViewDisclosure.onOpen();
          }}
          onRangeChange={(range) => dayViewDisclosure.onOpen()}
          onDrillDown={(date) => {
            setSelectedDate(date);
            dayViewDisclosure.onOpen();
          }}
          selectable
        />
      </Center>
      <DayView
        isOpen={dayViewDisclosure.isOpen}
        onClose={dayViewDisclosure.onClose}
        posts={props.posts?.filter(
          (row) =>
            new Date(row.scheduled_date).getDate() === selectedDate?.getDate()
        )}
        date={selectedDate}
        onNextClick={(lastDate) =>
          setSelectedDate(offsetDateByDays(lastDate, 1))
        }
        onPreviousClick={(lastDate) =>
          setSelectedDate(offsetDateByDays(lastDate, -1))
        }
        onDeleteClick={props.onDeleteClick}
        onEditClick={props.onEditClick}
      />
    </>
  );
}
