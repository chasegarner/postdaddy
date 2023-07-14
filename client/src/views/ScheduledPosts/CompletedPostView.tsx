import React from "react";
import { BaseView } from "./NewBaseView";
import { HStack, IconButton } from "@chakra-ui/react";
import { FiExternalLink } from "react-icons/fi";
import { useApplicationContext } from "../../context/UserInfoContext";
import { setPageTitle } from "../../utils";
import { CompletedPostMenu } from "./components/CompletedPostMenu";
import { PostGrid } from "./components/PostGrid";

export function CompletedPostView() {
  const appContext = useApplicationContext();

  const useOldReddit = appContext.user.settings.link_to_old_reddit;

  React.useEffect(() => {
    setPageTitle("Published Posts");
  }, []);

  return (
    <BaseView
      status="completed"
      dateRangeOptions={{
        mode: "past",
        managed: false,
      }}
      paginate={true}
      initialSortOrder="descending"
    >
      {(
        rows,
        sortOrder,
        promptDeleteRow,
        updateDateRange,
        changeSortOrder,
        paginationInfo
      ) => {
        return (
          <PostGrid
            posts={rows}
            generateEndButtons={(post) => {
              if (post.lifecycle !== "completed") {
                return;
              }
              return (
                <HStack spacing={1}>
                  <IconButton
                    // isDisabled={row.status.startsWith("deleted")}
                    variant={"ghost"}
                    aria-label="view on Reddit"
                    icon={<FiExternalLink />}
                    onClick={() =>
                      post.link &&
                      window.open(
                        (useOldReddit
                          ? "https://old.reddit.com"
                          : "https://reddit.com") + post.link,
                        "_blank"
                      )
                    }
                    size={"sm"}
                    fontSize={"1.25rem"}
                  />
                  <CompletedPostMenu post={post} updatePost={() => {}} />
                </HStack>
              );
            }}
          />
        );
      }}
    </BaseView>
  );
}

// function getDeletionDetail(status: PostStatus) {
//   switch (status) {
//     case "deleted":
//       return "Post was deleted via Reddit";
//     case "deleted-by-autodelete":
//       return "Post was deleted via autodeletion";
//     case "deleted-on-app":
//       return "Post was deleted manually through PostDaddy";
//     default:
//       return "";
//   }
// }
