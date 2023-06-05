import React from "react";
import { ContentFile, ContentResolution } from "../../api/content";
import {
  AspectRatio,
  Box,
  Button,
  Divider,
  HStack,
  IconButton,
  Stack,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import { NsfwAwareImage } from "../../components/NsfwAwareImage";
import { formatBytes } from "../../utils";
import { FaEdit, FaFileDownload, FaRegCopy, FaTrashAlt } from "react-icons/fa";
import { NsfwAwareVideo } from "../../components/NsfwAwareVideo";
import { FileDeleteModal } from "./components/FileDeleteModal";
import { useActionModal } from "../../components/ActionDialog";
import { makeShortFormatDate } from "../../utilities/date";
import { useDatePreferences } from "../../context/UserInfoContext";
import { FileContentClassificationInlineSelect } from "./components/FileContentClassificationInlineSelect";
import { FileCommentEditable } from "./components/FileCommentEditable";
import { FileTagSelectionMultiSelect } from "./components/FileTagSelectionMultiSelect";
import { RenameFileModal } from "./RenameFileModal";

interface Props {
  files: ContentFile[];
  allTags?: string[];
  popularTags?: string[];
  filenameTruncateLength?: number;
  updateFile: (file: ContentFile) => void;
  onDeleteFile: (file: ContentFile) => void;
  onAddTag?: (file: ContentFile, tag: string) => void;
  onDeleteTag?: (file: ContentFile, tag: string) => void;
}

export function ContentPreviewSidebar(props: Props) {
  const {
    files,
    allTags,
    popularTags,
    onDeleteFile,
    onAddTag,
    onDeleteTag,
    updateFile,
  } = props;
  const { pushModal } = useActionModal();
  const { timezone, use24HourTime } = useDatePreferences();

  if (files.length === 0) {
    return null;
  }

  const truncateAt = props.filenameTruncateLength ?? 24;

  // TODO: Handle multiple files

  const file = files[0]!;

  return (
    <Box
      overflowY={"scroll"}
      height={"100%"}
      as="aside"
      w="md"
      p="8"
      borderLeft={"1px"}
      borderColor={"gray.200"}
    >
      <Stack spacing="6" pb="16">
        <Stack spacing={"4"}>
          {(file.type === "image" || file.type === "animation") && (
            <AspectRatio ratio={10 / 7}>
              <NsfwAwareImage
                src={file.preview_url}
                nsfw={file.classification !== "sfw"}
                boxProps={{ borderRadius: "lg" }}
                imageProps={{ borderRadius: "lg" }}
              />
            </AspectRatio>
          )}
          {file.type === "video" && (
            <NsfwAwareVideo
              src={file.preview_url}
              nsfw={file.classification !== "sfw"}
              boxProps={{ borderRadius: "lg" }}
            />
          )}
          <HStack justify={"space-between"} align={"center"}>
            <Stack flex={1} spacing={0}>
              <HStack align="center" justify={"space-between"}>
                <Text
                  as="h2"
                  fontSize={"lg"}
                  fontWeight={"medium"}
                  color={"gray.900"}
                >
                  {file.filename.length > truncateAt
                    ? `${file.filename.substring(0, truncateAt)}...`
                    : file.filename}
                </Text>
                <HStack spacing={0}>
                  <Tooltip hasArrow label="Rename" placement="left">
                    <IconButton
                      color="gray.400"
                      aria-label={`Rename ${file.filename}`}
                      icon={<FaEdit />}
                      variant={"ghost"}
                      onClick={() =>
                        pushModal(RenameFileModal, {
                          initialValue: file.filename,
                          file: file,
                          onUpdate: updateFile,
                          setFileLoading: (value: boolean) => {},
                        })
                      }
                      size="sm"
                    />
                  </Tooltip>
                  <Tooltip hasArrow label="Copy filename" placement="left">
                    <IconButton
                      color="gray.400"
                      aria-label={`Copy filename for ${file.filename}`}
                      icon={<FaRegCopy />}
                      variant={"ghost"}
                      onClick={() =>
                        navigator.clipboard.writeText(file.filename)
                      }
                      size="sm"
                    />
                  </Tooltip>
                </HStack>
              </HStack>
              <Text fontSize="sm" fontWeight={"medium"} color={"gray.500"}>
                {formatBytes(file.size)}
              </Text>
            </Stack>
          </HStack>
        </Stack>
        <Stack>
          <Text fontWeight={"medium"} color="gray.900">
            File Info
          </Text>
          <Divider color={"gray.200"} />
          <Stack pt="1" spacing={"3"}>
            <InfoLabel
              label="Uploaded at"
              value={makeShortFormatDate(
                file.upload_date,
                timezone,
                use24HourTime
              )}
            />
            <InfoLabel
              label="Last posted"
              value={
                file.last_posted === "never"
                  ? file.last_posted
                  : makeShortFormatDate(
                      file.last_posted,
                      timezone,
                      use24HourTime
                    )
              }
            />
            {(file.type === "image" || file.type === "animation") && (
              <InfoLabel
                label="Dimensions"
                value={formatResolution(file.image.resolution)}
              />
            )}
            {file.type === "video" && (
              <>
                <InfoLabel
                  label="Dimensions"
                  value={formatResolution(file.video.resolution)}
                />
                <InfoLabel
                  label="Duration"
                  value={formatDuration(file.video.duration)}
                />
                <InfoLabel
                  label="Codec"
                  value={file.video.codec.toUpperCase()}
                />
              </>
            )}
          </Stack>
        </Stack>
        <Stack spacing={3}>
          <Text fontWeight={"medium"} color="gray.900">
            Classification
          </Text>
          <FileContentClassificationInlineSelect
            file={file}
            updateFile={updateFile}
          />
        </Stack>
        <Stack>
          <Text fontWeight={"medium"} color="gray.900">
            Tags
          </Text>
          <FileTagSelectionMultiSelect
            file={file}
            allTags={allTags ?? []}
            popularTags={popularTags ?? []}
            onAddTag={onAddTag}
            onDeleteTag={onDeleteTag}
            size={"sm"}
          />
        </Stack>
        <Stack>
          <Text fontWeight={"medium"} color="gray.900">
            Comment
          </Text>
          <HStack mt="2" justify={"space-between"} align={"center"}>
            <FileCommentEditable file={file} updateFile={updateFile} />
          </HStack>
        </Stack>
        <Stack spacing={3}>
          <Button
            size="md"
            leftIcon={<FaFileDownload />}
            onClick={(e) => {
              e.stopPropagation();
              window.open(file.original_url);
            }}
          >
            Download
          </Button>
          <Button
            size="md"
            leftIcon={<FaTrashAlt />}
            colorScheme="red"
            onClick={() => {
              pushModal(FileDeleteModal, {
                file: file,
                onDelete: () => onDeleteFile(file),
              });
            }}
          >
            Delete
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}

interface InfoLabelProps {
  label: string;
  value: string;
}

function InfoLabel(props: InfoLabelProps) {
  const { label, value } = props;
  return (
    <HStack
      pb="3"
      borderBottom={"1px"}
      color={"gray.200"}
      justify={"space-between"}
      align={"center"}
    >
      <Text fontSize={"sm"} fontWeight={"medium"} color="gray.500">
        {label}
      </Text>
      <Text fontSize={"sm"} fontWeight={"medium"} color="gray.900">
        {value}
      </Text>
    </HStack>
  );
}

function formatResolution(resolution: ContentResolution) {
  return `${resolution.x} x ${resolution.y}`;
}

function formatDuration(durationInMs: number) {
  const _milliseconds = Math.floor((durationInMs % 1000) / 100);
  const seconds = Math.floor((durationInMs / 1000) % 60);
  const minutes = Math.floor((durationInMs / (1000 * 60)) % 60);
  const hours = Math.floor((durationInMs / (1000 * 60 * 60)) % 24);

  const hoursFormat = hours < 10 ? "0" + hours : hours;
  const minutesFormat = minutes < 10 ? "0" + minutes : minutes;
  const secondsFormat = seconds < 10 ? "0" + seconds : seconds;

  return `${hoursFormat}:${minutesFormat}:${secondsFormat}`;
}
