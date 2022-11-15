import {
  Box,
  Button,
  Divider,
  Editable,
  EditablePreview,
  Flex,
  HStack,
  Input,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { HiSelector } from "react-icons/hi";
import { SubredditAutoCompleteInput } from "../../components/SubredditAutocompleteInput";
// import { HiSelector } from "react-icons/hi";
import { ContentGallery } from "./ContentGallery";

interface Props {}

export function ContentInspirationView(props: Props) {
  return (
    <Stack>
      <HStack>
        <CategorySwitcherButton />
        <SubredditSelectEditable />
      </HStack>
      <Divider />
      <ContentGallery data={[]} />
    </Stack>
  );
}

function CategorySwitcherButton() {
  return <Button rightIcon={<HiSelector />}>Subreddit</Button>;
}

function SubredditSelectEditable() {
  return (
    <Editable>
      <EditablePreview />
      <Input
        as={SubredditAutoCompleteInput}
        initialValue="apple"
        isLoading={false}
        onSubmit={() => {}}
        onChange={() => {}}
        submitOnBlur={true}
      />
    </Editable>
  );
}
