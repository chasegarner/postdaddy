import {
  Box,
  Button,
  Divider,
  HStack,
  Stack,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { HiSelector } from "react-icons/hi";
import { getSubredditMedia } from "../../api/subreddits";
import { SubredditAutoCompleteInput } from "../../components/SubredditAutocompleteInput";
import { SubredditMediaData } from "../../model/insights";
import { LoadingView } from "../LoadingView";
import { ContentGallery } from "./ContentGallery";
import { StarButton } from "./StarButton";

interface Props {}

export function ContentInspirationView(props: Props) {
  const [content, setContent] = React.useState<
    SubredditMediaData[] | undefined
  >();
  const [next, setNext] = React.useState<number | undefined>();

  async function getSubredditMediaCall() {
    const [success, response] = await getSubredditMedia("mildlyinteresting", 0);
    if (success && response.status === "ready") {
      setContent(response.data);
      setNext(response.next);
    }
  }

  React.useEffect(() => {
    getSubredditMediaCall();
  }, []);

  return (
    <Stack>
      <Box
        backgroundColor={"bg-canvas"}
        zIndex={1000}
        top={0}
        position={"sticky"}
        boxShadow={useColorModeValue("sm", "sm-dark")}
      >
        <Box px={6} py={6}>
          <HStack justify={"space-between"}>
            <HStack>
              <CategorySwitcherButton />
              <SubredditSelectEditable />
            </HStack>
            <HStack>
              <StarButton
                variant={"highContrastOutline"}
                on={false}
                aria-label={`Favorite __name__`}
                size="lg"
              />
            </HStack>
          </HStack>
        </Box>
        <Divider />
      </Box>

      <Box px={6} py={6}>
        {content === undefined && <LoadingView />}
        {content !== undefined && <ContentGallery data={content} />}
        {next !== undefined && (
          <Button mt="6" width={"100%"} colorScheme={"blue"} size="lg">
            Load More
          </Button>
        )}
      </Box>
    </Stack>
  );
}

function CategorySwitcherButton() {
  return (
    <Button
      size={"lg"}
      variant={"highContrastOutline"}
      rightIcon={<HiSelector />}
    >
      Subreddit
    </Button>
  );
}

function SubredditSelectEditable() {
  return (
    <SubredditAutoCompleteInput
      initialValue="apple"
      isLoading={false}
      onSubmit={() => {}}
      onChange={() => {}}
      submitOnBlur={true}
      size="lg"
    />
  );
}
