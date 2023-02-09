import { Stack, useToast } from "@chakra-ui/react";
import React from "react";
import { ApiErrorType } from "../../api/base";
import { getAllTags, ContentTag, createTag } from "../../api/content";
import { useActionModal } from "../../components/ActionDialog";
import { FilesTableView } from "../../components/content/FilesTableView";
import { showApiError } from "../../context/NotificationContext";
import {
  reloadUserInfo,
  useContextDispatch,
} from "../../context/UserInfoContext";
import { setPageTitle } from "../../utils";
import { AppContextFileStatusBar } from "./components/FileStatusBar";
import { FileUploadModal } from "./components/FileUploadModal";
import { ContentToolbar } from "./ContentToolbar";
import { FileActionsMenu } from "./FileActionsMenu";
import { ManageTagsModal } from "./ManageTagsModal";
import { useFilePaginator } from "./paging";
import { ContentSortBy, ContentSortOrder } from "./SortMenu";

export function MyContentView() {
  const toast = useToast();
  const dispatch = useContextDispatch();

  const { pushModal } = useActionModal();

  const [fileTags, setFileTags] = React.useState<ContentTag[] | undefined>();

  const [sortOrder, setSortOrder] =
    React.useState<ContentSortOrder>("ascending");
  const [sortBy, setSortBy] = React.useState<ContentSortBy>("name");

  async function loadFileTags() {
    const [success, response] = await getAllTags();

    if (success) {
      setFileTags(response.tags);
    } else {
      showApiError(toast, "Failed to load file tags", response);
    }
  }

  React.useEffect(() => {
    loadFileTags();
    setPageTitle("My Content");
  }, []);

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load files", error);
    return true;
  }

  const { files, paginator } = useFilePaginator(onError);

  React.useEffect(() => {
    paginator.reload({
      sortBy,
      sortOrder,
    });
    // TODO: This is a lot to have to reload to update 2 values...
    reloadUserInfo(dispatch);
  }, [sortBy, sortOrder]);

  return (
    <>
      <Stack height={"100vh"} flex="1" spacing={0}>
        <ContentToolbar
          onUploadClick={() => {
            pushModal(FileUploadModal, {
              onUploadComplete: () => {
                paginator.reload({
                  sortBy,
                  sortOrder,
                });
              },
            });
          }}
          onManageTagsClick={() =>
            pushModal(ManageTagsModal, {
              tags: fileTags,
            })
          }
          sortBy={sortBy}
          sortOrder={sortOrder}
          onChangeSortBy={(value) => setSortBy(value)}
          onChangeSortOrder={(value) => setSortOrder(value)}
        />
        <Stack overflowY={"scroll"} flex="1" bg={"bg-surface"}>
          <FilesTableView
            files={files}
            lastColumnControls={(file, index) => (
              <FileActionsMenu
                file={file}
                fileIndex={index}
                updateFile={paginator.updateItem}
                deleteFile={paginator.deleteItem}
                setFileLoading={() => {}}
                tags={fileTags}
                createTag={async (value) => {
                  const [success, response] = await createTag(value, "#13005A");
                  if (success) {
                    return true;
                  }
                  return false;
                }}
              />
            )}
          />
          <AppContextFileStatusBar />
        </Stack>
      </Stack>
    </>
  );
}
