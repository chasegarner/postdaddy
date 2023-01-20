import {
  Button,
  Heading,
  HStack,
  IconButton,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { FiExternalLink, FiTrash2 } from "react-icons/fi";
import { ApiErrorType } from "../../../api/base";
import {
  deleteImgurPost,
  getImgurPosts,
  GetImgurPostsResponse,
  ImgurPost,
} from "../../../api/imgur";
import { useActionModal } from "../../../components/ActionDialog";
import { Card } from "../../../components/Card";
import {
  ContentPreview,
  ContentType,
} from "../../../components/ContentPreview";
import RPTable, { Column } from "../../../components/RPTable";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../../context/NotificationContext";
import { Paginator } from "../../../utilities/new-page";

interface Cursor {
  rawCursor: string | undefined;
}

export function ImgurPostView() {
  const [imgurPosts, setImgurPosts] = React.useState<ImgurPost[] | undefined>();
  const [hasNext, setHasNext] = React.useState(false);
  const [loadingPosts, setLoadingPosts] = React.useState(false);

  const toast = useToast();
  const { showModal } = useActionModal();

  React.useEffect(() => {
    setImgurPosts(undefined);
    resetPaginator();
  }, []);

  async function requestMaker(
    cursor: Cursor
  ): Promise<[true, GetImgurPostsResponse] | [false, ApiErrorType]> {
    const [success, response] = await getImgurPosts(cursor.rawCursor);

    if (success) {
      return [true, response];
    }
    return [false, response];
  }

  function dataLoader(response: GetImgurPostsResponse) {
    return response.posts.records;
  }

  function cursorBuilder(
    response: GetImgurPostsResponse,
    lastCursor: Cursor
  ): Cursor | false {
    if (response.posts.cursor === null) {
      return false;
    }
    return { rawCursor: response.posts.cursor };
  }

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load Imgur posts", error);
    return true;
  }

  function onSuccess(posts: ImgurPost[], lastCursor: Cursor, hasNext: boolean) {
    setImgurPosts(posts);
    setHasNext(hasNext);
  }

  const [paginator] = React.useState(
    new Paginator(
      {
        requestMaker,
        dataLoader,
        cursorBuilder,
        onError,
        onSuccess,
      },
      { rawCursor: undefined }
    )
  );

  async function loadNext() {
    setLoadingPosts(true);
    await paginator.loadData();
    setLoadingPosts(false);
  }

  async function resetPaginator() {
    paginator.reset({ rawCursor: undefined });
    await loadNext();
  }

  const columns: Column<ImgurPost>[] = [
    {
      header: "Preview",
      transformer: (post) => (
        <ContentPreview
          initialContentType={ContentType.Image}
          content={post.link}
          nsfw={true}
        />
      ),
    },
    {
      header: "Posted As",
      transformer: (post) => <Text>r/{post.posted_as}</Text>,
    },
    {
      header: "",
      transformer: (post, index) => (
        <HStack>
          <IconButton
            aria-label={`Go to ${post.link}`}
            icon={<FiExternalLink />}
            onClick={() => window.open(post.link, "_blank")}
          />
          <IconButton
            aria-label={`Delete ${post.link}`}
            icon={<FiTrash2 />}
            onClick={() =>
              showModal({
                title: "Delete Post",
                children: (
                  <Stack>
                    <Text>Delete post "{post.link}" from Imgur?</Text>
                    <Text>This operation cannot be reversed.</Text>
                  </Stack>
                ),
                actionButtonText: "Delete Post",
                action: async (close, setLoading) => {
                  setLoading(true);
                  const [success, response] = await deleteImgurPost(post.link);
                  if (success) {
                    generateNotification(
                      {
                        title: "Post Deleted",
                        description: "Imgur post deleted successfully.",
                        type: NotificationType.Success,
                        hasClose: true,
                      },
                      toast
                    );
                    setImgurPosts(paginator.deleteItem(index));
                    close();
                  } else {
                    showApiError(
                      toast,
                      "Failed to delete Imgur post",
                      response
                    );
                  }
                  setLoading(false);
                },
                actionButtonProps: { colorScheme: "red" },
              })
            }
          />
        </HStack>
      ),
    },
  ];

  const hasPosts = imgurPosts && imgurPosts.length > 0;

  return (
    <Card>
      <Stack spacing={12}>
        {!hasPosts && <NoContentView />}
        {hasPosts && (
          <>
            <RPTable
              columns={columns}
              rows={imgurPosts}
              keyGetter={(post) => post.link}
            />
            <HStack justify={"space-between"}>
              <Text fontSize={"sm"}>Loaded {imgurPosts?.length} post(s)</Text>
              {hasNext && (
                <Button
                  size="sm"
                  isLoading={loadingPosts}
                  onClick={async () => await loadNext()}
                >
                  Load More
                </Button>
              )}
            </HStack>
          </>
        )}
      </Stack>
    </Card>
  );
}

function NoContentView() {
  return (
    <Stack padding={10} align={"center"} justify={"center"}>
      <Heading size={"xs"}>No content.</Heading>
      <Text
        align={"center"}
        maxW={"md"}
        color="gray.500"
        fontSize={"md"}
        pb={4}
      >
        Images and videos appear here when posting NSFW content to Reddit via
        "My Content".
      </Text>
    </Stack>
  );
}
