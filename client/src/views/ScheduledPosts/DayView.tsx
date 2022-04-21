import {
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  Text,
  useDisclosure,
} from "@chakra-ui/react";
import React from "react";
import { PostRow } from "../../model/posts";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  post?: PostRow;
}

export function DayView(props: Props) {
  return (
    <Drawer
      isOpen={props.isOpen}
      placement="right"
      onClose={props.onClose}
      size={"md"}
      // finalFocusRef={btnRef}
    >
      <DrawerOverlay />
      <DrawerContent>
        <DrawerCloseButton />
        <DrawerHeader>
          {props.post?.scheduled_date ?? "How did you get here lol"}
        </DrawerHeader>

        <DrawerBody>
          <Text>Body content goes here...</Text>
        </DrawerBody>

        <DrawerFooter>
          <Text>Timezone is America/Phoenix...</Text>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
