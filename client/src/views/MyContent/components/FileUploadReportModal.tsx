import {
  Button,
  ButtonGroup,
  Grid,
  GridItem,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Text,
} from "@chakra-ui/react";
import React from "react";
import { ContentFile, UploadError } from "../../../api/content";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import { useIsDesktop } from "../../../hooks/desktop";
import { truncateStringWithEllipsis } from "../../../utilities/string";

interface OwnProps {
  items: (ContentFile | UploadError | null)[];
}

type Props = OwnProps & ManagableDialogProps;

export function FileUploadReportModal(props: Props) {
  const isDesktop = useIsDesktop();

  const initialFocusRef = React.useRef<any>();

  const { items, isOpen, onClose, onCloseComplete } = props;

  const notFoundCount = items.filter((item) => item === null).length;
  const errors = items.filter(
    (item) => item?.type === "error",
  ) as unknown as UploadError[];

  return (
    <Modal
      initialFocusRef={initialFocusRef}
      isOpen={isOpen}
      onClose={onClose}
      onCloseComplete={onCloseComplete}
      size="2xl"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">File Upload Errors</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack>
            <Grid gap="5" templateColumns="2fr 5fr">
              <GridItem>
                <Text fontSize={isDesktop ? "md" : "sm"} fontWeight="medium">
                  Filename
                </Text>
              </GridItem>
              <GridItem>
                <Text fontSize={isDesktop ? "md" : "sm"} fontWeight="medium">
                  Error
                </Text>
              </GridItem>
              {errors.map((item) => (
                // <ErrorUpload error={item} key={item.id} />
                <>
                  <GridItem>
                    <Text fontSize={isDesktop ? "md" : "sm"}>
                      {truncateStringWithEllipsis(item.filename, 21)}
                    </Text>
                  </GridItem>
                  <GridItem>
                    <Text fontSize={isDesktop ? "md" : "sm"}>
                      {userReadableErrors[item.code]}
                    </Text>
                  </GridItem>
                </>
              ))}
            </Grid>
            {notFoundCount > 0 && (
              <Text>
                {notFoundCount === 1 ? "1 item " : `${notFoundCount} items `}{" "}
                are unprocessed and cannot be found. Reload the page to see if
                the files have appeared or try uploading them again later.
              </Text>
            )}
          </Stack>
        </ModalBody>
        <ModalFooter>
          <ButtonGroup>
            <Button size={isDesktop ? "md" : "sm"} onClick={onClose}>
              Close
            </Button>
          </ButtonGroup>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

interface ErrorUploadProps {
  error: UploadError;
}

function ErrorUpload(props: ErrorUploadProps) {
  const { error } = props;
  return (
    <Grid gap="5" templateColumns="2fr 5fr">
      <GridItem>{truncateStringWithEllipsis(error.filename, 21)}</GridItem>
      <GridItem>{userReadableErrors[error.code]}</GridItem>
    </Grid>
  );
}

const userReadableErrors: Record<UploadError["code"], string> = {
  bad_metadata: "Application error. Try refreshing the app, then try again.",
  bad_token: "Application error. Try refreshing the app, then try again.",
  bad_user: "Application error. Try refreshing the app, then try again.",
  bad_type:
    "Not an accepted file type. Files must be images, animations, or videos.",
  disallowed_mime:
    "PostDaddy doesn't support images/videos with this file type.",
  filename_taken:
    "Filenames must be unique. Renamed the file, then try uploading it again.",
  infected: "File is reported as infected with malware.",
  max_duration_exceeded: "Video files can't be more than 15 minutes long.",
  max_image_size_exceeded: "You cannot upload image files larger than 20MB.",
  max_gif_size_exceeded:
    "You cannot upload an animated GIF file larger than 100MB.",
  max_video_size_exceeded: "You cannot upload video files larger than 1GB.",
  quota_exceeded:
    "Uploading this file would exceed your acccount's storage quota.",
};
