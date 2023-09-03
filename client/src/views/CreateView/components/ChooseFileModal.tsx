import {
  Button,
  Flex,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { ApiErrorType } from "../../../api/base";
import { ContentFile, getContentFile } from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import { FilesTableView } from "../../../components/content/FilesTableView";
import {
  Uploader,
  UploaderStatus,
} from "../../../components/uploader/Uploader";
import { showApiError } from "../../../context/NotificationContext";
import { useContextDispatch } from "../../../context/UserInfoContext";
import { useFileSearchState, useFiles } from "../../../hooks/files";
import { SmallSortFilter } from "../../MyContent/ContentToolbar";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../../routes";
import { useIsDesktop } from "../../../hooks/desktop";
import { sleep } from "../../../utils";

interface OwnProps {
  onSelect: (file: ContentFile, uuid: string) => void;
  onUploadComplete: () => void;
  onUploadFailure: (error: ApiErrorType) => void;
}

type Props = ManagableDialogProps & OwnProps;

export function ChooseFileModal(props: Props) {
  const [uploaderStatus, setUploaderStatus] =
    React.useState<UploaderStatus>("initial");
  const [tabIndex, setTabIndex] = React.useState(0);

  const allowClose = uploaderStatus !== "uploading";

  return (
    <Modal
      closeOnEsc={allowClose}
      closeOnOverlayClick={allowClose}
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size="4xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">Choose File</ModalHeader>
        {allowClose && <ModalCloseButton />}
        <ModalBody>
          <Tabs index={tabIndex} onChange={(index) => setTabIndex(index)}>
            {uploaderStatus === "initial" && (
              <TabList>
                <Tab>Select from Library</Tab>
                <Tab>Upload</Tab>
              </TabList>
            )}
            <TabPanels>
              <TabPanel px={0}>
                <FileView
                  onClose={props.onClose}
                  onSelect={props.onSelect}
                  onUploadClick={() => setTabIndex(1)}
                />
              </TabPanel>
              <TabPanel px={0}>
                <Uploader
                  allowMultiple={false}
                  onClose={props.onClose}
                  onUploadComplete={async (_files, uuids) => {
                    setUploaderStatus("completed");
                    props.onUploadComplete();
                    if (uuids[0] !== undefined) {
                      await sleep(5000);
                      const [success, response] = await getContentFile(
                        uuids[0],
                      );
                      if (success) {
                        props.onSelect(response.file, uuids[0]);
                      } else {
                        props.onUploadFailure(response);
                      }
                      props.onClose();
                    }
                  }}
                  onUploadStart={() => {
                    setUploaderStatus("uploading");
                  }}
                />
              </TabPanel>
            </TabPanels>
          </Tabs>
        </ModalBody>
        <ModalFooter />
      </ModalContent>
    </Modal>
  );
}

interface FileViewProps {
  onSelect: (file: ContentFile, uuid: string) => void;
  onUploadClick: () => void;
  onClose: () => void;
}

function FileView(props: FileViewProps) {
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const onLoadFilesError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to load files", error);
      return true;
    },
    [toast],
  );

  const onLoadTagsError = React.useCallback(
    (error: ApiErrorType) => {
      showApiError(toast, "Failed to load file tags", error);
    },
    [toast],
  );

  const {
    sortOrder,
    setSortOrder,
    sortBy,
    setSortBy,
    contentClassificationFilter,
    setContentClassificationFilter,
    tagFilter,
    setTagFilter,
    fileTypeFilter,
    setFileTypeFilter,
    redditSubmissionFilter,
    setRedditSubmissionFilter,
    filtersEnabled,
    clearAllFilters,
  } = useFileSearchState({ initialSortOrder: "descending" });

  const filesData = useFiles({
    sortBy,
    sortOrder,
    contentClassificationFilter,
    tagFilter,
    fileTypeFilter,
    redditSubmissionFilter,
    onLoadFilesError,
    onLoadTagsError,
  });

  const { fileTags, files, hasNext, loadNext, hasError, isLoading } = filesData;

  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(true);

  return (
    <Flex direction="column" maxH="50vh" overflowY="scroll">
      <SmallSortFilter
        allTags={fileTags ?? []}
        clearAllFilters={clearAllFilters}
        contentClassificationFilter={contentClassificationFilter}
        fileTypeFilter={fileTypeFilter}
        redditSubmissionFilter={redditSubmissionFilter}
        filterToolbarOpen
        filtersEnabled={filtersEnabled}
        onChangeContentClassificationFilter={setContentClassificationFilter}
        onChangeFileTypeFilter={setFileTypeFilter}
        onChangeSortBy={(value) => setSortBy(value)}
        onChangeSortOrder={(value) => setSortOrder(value)}
        onChangeTagFilter={setTagFilter}
        onChangeRedditSubmissionFilter={setRedditSubmissionFilter}
        setFilterToolbarOpen={setFilterToolbarOpen}
        sortBy={sortBy}
        sortOrder={sortOrder}
        tagFilter={tagFilter}
        disableSortMenuPortal={true}
      />
      <FilesTableView
        files={files}
        hasNext={hasNext}
        hasError={hasError}
        hideColumns={{ size: true }}
        isLoading={isLoading}
        lastColumnControls={(file, index) => (
          <Button
            onClick={() => {
              props.onSelect(file, file.id);
              props.onClose();
            }}
            size="sm"
          >
            Select
          </Button>
        )}
        loadNext={loadNext}
        onUploadClick={props.onUploadClick}
        selectedFiles={[]}
        clearFilters={filtersEnabled ? clearAllFilters : undefined}
        filenameTruncateLength={isDesktop ? 22 : 18}
      />
    </Flex>
  );
}

interface SelectOnlyOwnProps {
  onSelect: (file: ContentFile, uuid: string) => void;
}

type SelectOnlyProps = ManagableDialogProps & SelectOnlyOwnProps;

export function SelectOnlyChooseFileModal(props: SelectOnlyProps) {
  const navigate = useNavigate();

  async function navigateToFileUpload() {
    await sleep(200);
    navigate(`${Paths.MyContent}?showUpload=true`);
  }

  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size="4xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">Choose File</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <FileView
            onClose={props.onClose}
            onSelect={props.onSelect}
            onUploadClick={() => {
              props.onClose();
              navigateToFileUpload();
            }}
          />
        </ModalBody>
        <ModalFooter />
      </ModalContent>
    </Modal>
  );
}
