import React from "react";
import { ManagableDialogProps } from "../../../components/ActionDialog";
import {
  Box,
  Button,
  HStack,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Radio,
  RadioGroup,
  Stack,
  Text,
} from "@chakra-ui/react";
import { SubredditAutoCompleteInput } from "../../../components/SubredditAutoCompleteDropdown";
import { useApplicationContext } from "../../../context/UserInfoContext";
import { RedditSubmissionFilter } from "../../../hooks/files";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  initialFilter: RedditSubmissionFilter | undefined;
  onApply: (filter: RedditSubmissionFilter) => void;
}

type SelectOnlyProps = ManagableDialogProps & Props;

type Status = "used" | "unused";
type SubredditFilter = "any" | "selected";

export function SubmissionStatusSelectModal(props: SelectOnlyProps) {
  const { user } = useApplicationContext();
  const isDesktop = useIsDesktop();
  const { onApply, onClose } = props;

  const [selectedStatus, setSelectedStatus] = React.useState<Status>("used");
  const [selectedSubredditFilter, setSelectedSubredditFilter] =
    React.useState<SubredditFilter>("any");
  const [selectedSubreddit, setSelectedSubreddit] = React.useState("");

  return (
    <Modal
      isOpen={props.isOpen}
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      size="lg"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader userSelect="none">Filter by Submission Status</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Stack spacing={6}>
            <Stack spacing={3}>
              <Text fontWeight={"medium"}>Display files that are:</Text>
              <RadioGroup
                value={selectedStatus}
                onChange={(value) => setSelectedStatus(value as Status)}
              >
                <Stack direction={isDesktop ? "row" : "column"} spacing={4}>
                  <Radio value="used">Scheduled or Posted</Radio>
                  <Radio value="unused">Unscheduled</Radio>
                </Stack>
              </RadioGroup>
            </Stack>
            <Stack spacing={3}>
              <Text fontWeight={"medium"}>To:</Text>
              <RadioGroup
                value={selectedSubredditFilter}
                onChange={(value) =>
                  setSelectedSubredditFilter(value as SubredditFilter)
                }
              >
                <Stack direction={isDesktop ? "row" : "column"} spacing={4}>
                  <Radio value="any">Any Subreddit</Radio>
                  <Radio value="selected">Selected Subreddit</Radio>
                </Stack>
              </RadioGroup>
              <Box mt={1} zIndex={1}>
                <SubredditAutoCompleteInput
                  isLoading={false}
                  isDisabled={selectedSubredditFilter === "any"}
                  onChange={async (value) => {
                    setSelectedSubreddit(value.trim());
                  }}
                  onSubmit={async (value) => {
                    setSelectedSubreddit(value);
                  }}
                  showNsfw={user.settings.show_nsfw_in_autocomplete}
                  submitOnBlur
                  value={selectedSubreddit}
                />
              </Box>
            </Stack>
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button
            isDisabled={
              selectedSubredditFilter === "selected" && selectedSubreddit === ""
            }
            colorScheme="blue"
            onClick={() => {
              onApply({
                used: selectedStatus === "used",
                subreddit:
                  selectedSubredditFilter === "any" ? null : selectedSubreddit,
              });
              onClose();
            }}
          >
            Apply Filter
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
