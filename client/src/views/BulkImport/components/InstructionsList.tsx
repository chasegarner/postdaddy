import { ListItem, ListProps, OrderedList } from "@chakra-ui/react";
import React from "react";

interface Props {
  listStylePostition?: ListProps["listStylePosition"];
}

export function InstructionsList(props: Props) {
  return (
    <OrderedList
      spacing={1.5}
      listStylePosition={props.listStylePostition ?? "inside"}
    >
      <ListItem>Download the CSV template file.</ListItem>
      <ListItem>
        With Excel or another spreadsheet program, add posts to the template.
        Each row represents one post. See the instructions below for how to fill
        each column.
      </ListItem>
      <ListItem>Export the spreadsheet as a CSV file.</ListItem>
      <ListItem>
        Upload the completed CSV file to begin importing posts.
      </ListItem>
    </OrderedList>
  );
}
