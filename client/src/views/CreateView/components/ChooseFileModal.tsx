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
import {
  useFileSearchParams,
  useFileSearchState,
  useFiles,
} from "../../../hooks/files";
import { SmallSortFilter } from "../../MyContent/ContentToolbar";
import { useNavigate } from "react-router-dom";
import { Paths } from "../../../routes";

interface OwnProps {
  onSelect: (file: ContentFile, uuid: string) => void;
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
      size="4xl"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      closeOnEsc={allowClose}
      closeOnOverlayClick={allowClose}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect={"none"}>Choose File</ModalHeader>
        {allowClose && <ModalCloseButton />}
        <ModalBody>
          <Tabs index={tabIndex} onChange={(index) => setTabIndex(index)}>
            {uploaderStatus === "initial" && (
              <TabList>
                <Tab>Upload</Tab>
                <Tab>Select from Library</Tab>
              </TabList>
            )}
            <TabPanels>
              <TabPanel>
                <Uploader
                  allowMultiple={false}
                  completedView={(files, uuids) => {
                    return null;
                  }}
                  onUploadStart={() => {
                    setUploaderStatus("uploading");
                  }}
                  onUploadComplete={async (_files, uuids) => {
                    setUploaderStatus("completed");
                    if (uuids[0] !== undefined) {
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
                  onClose={props.onClose}
                />
              </TabPanel>
              <TabPanel>
                <FileView
                  onUploadClick={() => setTabIndex(0)}
                  onClose={props.onClose}
                  onSelect={props.onSelect}
                />
              </TabPanel>
            </TabPanels>
          </Tabs>
        </ModalBody>
        <ModalFooter></ModalFooter>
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
  const dispatch = useContextDispatch();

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
    filtersEnabled,
    clearAllFilters,
  } = useFileSearchState({ initialSortOrder: "descending" });

  const filesData = useFiles({
    sortBy,
    sortOrder,
    contentClassificationFilter,
    tagFilter,
    fileTypeFilter,
    onLoadFilesError,
    onLoadTagsError,
  });

  const { fileTags, files, hasNext, loadNext, isLoading } = filesData;

  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(true);

  return (
    <Flex maxH={"50vh"} overflowY={"scroll"} direction={"column"}>
      <SmallSortFilter
        allTags={fileTags ?? []}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onChangeSortBy={(value) => setSortBy(value)}
        onChangeSortOrder={(value) => setSortOrder(value)}
        tagFilter={tagFilter}
        contentClassificationFilter={contentClassificationFilter}
        onChangeContentClassificationFilter={setContentClassificationFilter}
        fileTypeFilter={fileTypeFilter}
        onChangeFileTypeFilter={setFileTypeFilter}
        onChangeTagFilter={setTagFilter}
        filtersEnabled={filtersEnabled}
        clearAllFilters={clearAllFilters}
        filterToolbarOpen={true}
        setFilterToolbarOpen={setFilterToolbarOpen}
      />
      <FilesTableView
        files={files}
        selectedFiles={[]}
        hasNext={hasNext}
        loadNext={loadNext}
        isLoading={isLoading}
        onUploadClick={props.onUploadClick}
        hideColumns={{ size: true }}
        lastColumnControls={(file, index) => (
          <Button
            size="sm"
            onClick={() => {
              props.onSelect(file, file.id);
              props.onClose();
            }}
          >
            Select
          </Button>
        )}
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
  return (
    <Modal
      size="4xl"
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect={"none"}>Choose File</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <FileView
            onUploadClick={() => navigate(Paths.MyContent + "?showUpload=true")}
            onClose={props.onClose}
            onSelect={props.onSelect}
          />
        </ModalBody>
        <ModalFooter></ModalFooter>
      </ModalContent>
    </Modal>
  );
}
