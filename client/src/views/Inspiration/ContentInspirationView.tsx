import {
  Box,
  Button,
  Divider,
  HStack,
  Stack,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { HiSelector } from "react-icons/hi";
import { useSearchParams } from "react-router-dom";
import {
  favoriteSubreddit,
  getSubredditMedia,
  GetSubredditMediaResponse,
  getUserSubredditInfo,
  GetUserSubredditInfoResponse,
  unfavoriteSubreddit,
} from "../../api/subreddits";
import { IndexLoader } from "../../components/IndexLoader";
import { SubredditAutoCompleteInput } from "../../components/SubredditAutoCompleteDropdown";
import { showApiError } from "../../context/NotificationContext";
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
  const [userSubredditInfo, setUserSubredditInfo] = React.useState<
    GetUserSubredditInfoResponse | undefined
  >();
  const [next, setNext] = React.useState<number | undefined>();

  const toast = useToast();

  const shadow = useColorModeValue("md", "md-dark");

  async function getSubredditMediaCall() {
    const sr = searchParams.get("subreddit");
    if (!sr) {
      return;
    }

    if (content?.status === "ready") {
      setContent(undefined);
    }

    const [success, response] = await getSubredditMedia(sr, 0);
    if (success && response.status === "ready") {
      setContent(response);
      setNext(response.next);
      setLastSubreddit(sr);
    } else if (success) {
      setContent(response);
    }
  }

  async function getUserSubredditInfoCall() {
    const sr = searchParams.get("subreddit");
    if (!sr) {
      return;
    }

    if (userSubredditInfo !== undefined) {
      setUserSubredditInfo(undefined);
    }

    const [success, response] = await getUserSubredditInfo(sr);
    if (success) {
      setUserSubredditInfo(response);
    }
  }

  React.useEffect(() => {
    if (searchParams.get("subreddit") === null) {
      searchParams.set("subreddit", getLastSubreddit());
      setSearchParams(searchParams);
    }
    // TODO: Run these both concurrently
    getSubredditMediaCall();
    getUserSubredditInfoCall();
  }, []);

  React.useEffect(() => {
    // TODO: Run these both concurrently
    getSubredditMediaCall();
    getUserSubredditInfoCall();
  }, [searchParams]);

  const subreddit = searchParams.get("subreddit");

  if (!subreddit) {
    return null;
  }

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
                initialValue={subreddit}
                isLoading={content?.status === "pending"}
                onSubmit={(newSubreddit) => {
                  searchParams.set("subreddit", newSubreddit);
                  setSearchParams(searchParams);
                }}
                onChange={() => {}}
                submitOnBlur={false}
                size="lg"
              />
            </HStack>
            <HStack>
              {userSubredditInfo !== undefined && (
                <StarButton
                  variant={"highContrastOutline"}
                  initialState={userSubredditInfo.data.favorited}
                  aria-label={`Favorite __name__`}
                  size="lg"
                  onOn={async () => {
                    const [success, response] = await favoriteSubreddit(
                      subreddit
                    );
                    if (success) {
                      return true;
                    } else {
                      showApiError(
                        toast,
                        "Failed to favorite Subreddit.",
                        response
                      );
                      return false;
                    }
                  }}
                  onOff={async () => {
                    const [success, response] = await unfavoriteSubreddit(
                      subreddit
                    );
                    if (success) {
                      return true;
                    } else {
                      showApiError(
                        toast,
                        "Failed to unfavorite Subreddit.",
                        response
                      );
                      return false;
                    }
                  }}
                />
              )}
            </HStack>
          </HStack>
        </Box>
        <Divider />
      </Box>

      <Box px={6} py={6}>
        {content === undefined && <LoadingView />}
        {content !== undefined && content.status === "pending" && (
          <IndexLoader
            reload={async () => await getSubredditMediaCall()}
            subredditName={subreddit}
            firstTime={true}
          />
        )}
        {content !== undefined && content.status === "ready" && (
          <>
            <ContentGallery data={content.data} />
            {next !== undefined && (
              <Button mt="6" width={"100%"} colorScheme={"blue"} size="lg">
                Load More
              </Button>
            )}
          </>
        )}
        {content !== undefined && content.status === "failed" && (
          <>{content.reason}</>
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
