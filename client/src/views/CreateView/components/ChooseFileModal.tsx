import {
  Button,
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
} from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import {
  Uploader,
  UploaderStatus,
} from "../../../components/uploader/Uploader";

interface OwnProps {
  onSelect: (uuid: string) => void;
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
      closeOnEsc={allowClose}
      closeOnOverlayClick={allowClose}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Choose File</ModalHeader>
        {allowClose && <ModalCloseButton />}
        <ModalBody>
          <Tabs onChange={(index) => setTabIndex(index)}>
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
                  onUploadComplete={(_files, uuids) => {
                    setUploaderStatus("completed");
                    if (uuids[0] !== undefined) {
                      props.onSelect(uuids[0]);
                      props.onClose();
                    }
                  }}
                  onClose={props.onClose}
                />
              </TabPanel>
              <TabPanel></TabPanel>
            </TabPanels>
          </Tabs>
        </ModalBody>

        <ModalFooter>{tabIndex !== 0 && <Button>Select</Button>}</ModalFooter>
      </ModalContent>
    </Modal>
  );
}
