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
import { useFilePaginator } from "../../MyContent/paging";
import { ContentSortBy, ContentSortOrder } from "../../MyContent/SortMenu";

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
        <ModalHeader>Choose File</ModalHeader>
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
                        uuids[0]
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

  // const [fileTags, setFileTags] = React.useState<ContentTag[] | undefined>();

  const [sortOrder, setSortOrder] =
    React.useState<ContentSortOrder>("ascending");
  const [sortBy, setSortBy] = React.useState<ContentSortBy>("name");

  // async function loadFileTags() {
  //   const [success, response] = await getAllTags();

  //   if (success) {
  //     setFileTags(response.tags);
  //   } else {
  //     showApiError(toast, "Failed to load file tags", response);
  //   }
  // }

  // React.useEffect(() => {
  //   loadFileTags();
  //   setPageTitle("My Content");
  // }, []);

  function onError(error: ApiErrorType) {
    showApiError(toast, "Failed to load files", error);
    return true;
  }

  const { files, paginator } = useFilePaginator(onError);

  React.useEffect(() => {
    paginator.reload({
      sortBy,
      sortOrder,
      tagFilter: undefined,
      fileTypeFilter: undefined,
      contentClassificationFilter: undefined,
    });
  }, [sortBy, sortOrder]);

  return (
    <Flex maxH={"50vh"} overflowY={"scroll"}>
      <FilesTableView
        files={files}
        selectedFiles={[]}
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
