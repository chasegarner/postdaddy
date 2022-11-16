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
import { useSearchParams } from "react-router-dom";
import {
  getSubredditMedia,
  GetSubredditMediaResponse,
} from "../../api/subreddits";
import { SubredditAutoCompleteInput } from "../../components/SubredditAutocompleteInput";
import { SubredditMediaData } from "../../model/insights";
import { LoadingView } from "../LoadingView";
import { ContentGallery } from "./ContentGallery";
import { StarButton } from "./StarButton";

function getLastSubreddit(): string {
  return localStorage.getItem("inspiration-subreddit") ?? "mildlyinteresting";
}

function setLastSubreddit(subreddit: string) {
  localStorage.setItem("inspiration-subreddit", subreddit);
}

interface Props {}

export function ContentInspirationView(props: Props) {
  const [searchParams, setSearchParams] = useSearchParams();

  const [content, setContent] = React.useState<
    GetSubredditMediaResponse | undefined
  >();
  const [next, setNext] = React.useState<number | undefined>();

  const shadow = useColorModeValue("md", "md-dark");

  async function getSubredditMediaCall() {
    const sr = searchParams.get("subreddit");
    if (!sr) {
      return;
    }
    setContent(undefined);
    const [success, response] = await getSubredditMedia(sr, 0);
    if (success && response.status === "ready") {
      setContent(response);
      setNext(response.next);
      setLastSubreddit(sr);
    }
  }

  React.useEffect(() => {
    if (searchParams.get("subreddit") === null) {
      searchParams.set("subreddit", getLastSubreddit());
      setSearchParams(searchParams);
    }
    getSubredditMediaCall();
  }, []);

  React.useEffect(() => {
    getSubredditMediaCall();
  }, [searchParams]);

  return (
    <Stack>
      <Box
        backgroundColor={"bg-canvas"}
        zIndex={1000}
        top={0}
        position={"sticky"}
        boxShadow={shadow}
      >
        <Box px={6} py={6}>
          <HStack justify={"space-between"}>
            <HStack spacing={"4"}>
              <CategorySwitcherButton />
              <SubredditAutoCompleteInput
                initialValue={getLastSubreddit()}
                isLoading={false}
                onSubmit={(newSubreddit) => {
                  searchParams.set("subreddit", newSubreddit);
                  setSearchParams(searchParams);
                }}
                onChange={() => {}}
                submitOnBlur={true}
                size="lg"
              />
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
        {content !== undefined && content.status === "ready" && (
          <ContentGallery data={content.data} />
        )}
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
