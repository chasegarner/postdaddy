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
import { truncateStringWithEllipsis } from "../../../utils";
import { useIsDesktop } from "../../../hooks/desktop";

interface OwnProps {
  items: (ContentFile | UploadError | null)[];
}

type Props = OwnProps & ManagableDialogProps;

export function ImportErrorsReportModal(props: Props) {
  const isDesktop = useIsDesktop();

  const initialFocusRef = React.useRef<any>();

  const { items, isOpen, onClose, onCloseComplete } = props;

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
        <ModalHeader userSelect="none">Failed Imports</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack>
            <Grid gap="5" templateColumns={"2fr 5fr"}>
              <GridItem>
                <Text fontSize={isDesktop ? "md" : "sm"} fontWeight={"medium"}>
                  Filename
                </Text>
              </GridItem>
              <GridItem>
                <Text fontSize={isDesktop ? "md" : "sm"} fontWeight={"medium"}>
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
