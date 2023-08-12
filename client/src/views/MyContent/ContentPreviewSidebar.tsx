import React from "react";
import { ContentFile, ContentResolution } from "../../api/content";
import {
  AspectRatio,
  Box,
  Button,
  Divider,
  HStack,
  Icon,
  IconButton,
  Stack,
  Text,
  Tooltip,
  useColorModeValue,
} from "@chakra-ui/react";
import { NsfwAwareImage } from "../../components/NsfwAwareImage";
import { formatBytes } from "../../utils";
import {
  FaEdit,
  FaExclamationTriangle,
  FaFileDownload,
  FaRegCopy,
  FaTrashAlt,
} from "react-icons/fa";
import { NsfwAwareVideo } from "../../components/NsfwAwareVideo";
import { FileDeleteModal } from "./components/FileDeleteModal";
import { useActionModal } from "../../components/ActionDialog";
import { makeShortFormatDate } from "../../utilities/date";
import { useDatePreferences } from "../../context/UserInfoContext";
import { FileContentClassificationInlineSelect } from "./components/FileContentClassificationInlineSelect";
import { FileCommentEditable } from "./components/FileCommentEditable";
import { FileTagSelectionMultiSelect } from "./components/FileTagSelectionMultiSelect";
import { RenameFileModal } from "./RenameFileModal";
import { useIsDesktop } from "../../hooks/desktop";

interface Props {
  files: ContentFile[];
  allTags?: string[];
  filenameTruncateLength?: number;
  updateFile: (file: ContentFile) => void;
  onDeleteFile: (file: ContentFile) => void;
  onAddTag?: (file: ContentFile, tag: string) => void;
  onDeleteTag?: (file: ContentFile, tag: string) => void;
}

export function ContentPreviewSidebar(props: Props) {
  const { files, allTags, onDeleteFile, onAddTag, onDeleteTag, updateFile } =
    props;
  const { pushModal } = useActionModal();
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();

  if (files.length === 0) {
    return null;
  }

  const truncateAt = props.filenameTruncateLength ?? 24;

  // TODO: Handle multiple files

  const file = files[0]!;

  const showGifWarning =
    file.type === "animation" &&
    file.mime === "image/gif" &&
    file.size > 100_000_000;
  const showAdultVideoTruncationWarning =
    file.type === "video" &&
    file.classification === "adult" &&
    file.video.duration > 60_000;

  const titleTextColor = useColorModeValue("gray.900", "gray.100");
  const labelTextColor = useColorModeValue("gray.500", "gray.500");
  const iconButtonColor = useColorModeValue("gray.400", "gray.600");

  return (
    <Stack position={"relative"} spacing="6" pb="16">
      <Stack spacing={"4"}>
        {file.type === "image" && (
          <AspectRatio ratio={10 / 7}>
            <NsfwAwareImage
              src={file.preview_url}
              nsfw={file.classification !== "sfw"}
              boxProps={{ borderRadius: "lg" }}
              imageProps={{ borderRadius: "lg" }}
            />
          </AspectRatio>
        )}
        {(file.type === "video" || file.type === "animation") && (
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
                color={titleTextColor}
              >
                {file.filename.length > truncateAt
                  ? `${file.filename.substring(0, truncateAt)}...`
                  : file.filename}
              </Text>
              <HStack spacing={0}>
                {isDesktop && (
                  <Tooltip hasArrow label="Rename" placement="left">
                    <IconButton
                      color={iconButtonColor}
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
                )}
                <Tooltip hasArrow label="Copy filename" placement="left">
                  <IconButton
                    color={iconButtonColor}
                    aria-label={`Copy filename for ${file.filename}`}
                    icon={<FaRegCopy />}
                    variant={"ghost"}
                    onClick={() => navigator.clipboard.writeText(file.filename)}
                    size="sm"
                  />
                </Tooltip>
              </HStack>
            </HStack>
            <Text fontSize="sm" fontWeight={"medium"} color={labelTextColor}>
              {formatBytes(file.size)}
            </Text>
          </Stack>
        </HStack>
      </Stack>
      {showGifWarning && (
        <HStack spacing={"4"}>
          <Icon color="muted" as={FaExclamationTriangle}></Icon>
          <Text fontSize={"sm"} color={"muted"}>
            This GIF is larger than 100MB. It will be uploaded as a video.
          </Text>
        </HStack>
      )}
      {showAdultVideoTruncationWarning && (
        <HStack spacing={"4"}>
          <Icon color="muted" as={FaExclamationTriangle}></Icon>
          <Text fontSize={"sm"} color={"muted"}>
            This video is longer than 1 minute. Only the first minute will be
            uploaded to RedGIFs.
          </Text>
        </HStack>
      )}
      <Stack>
        <Text fontWeight={"medium"} color={titleTextColor}>
          File Info
        </Text>
        <Divider />
        <Stack pt="1" spacing={"3"}>
          <InfoLabel
            label="Uploaded at"
            value={makeShortFormatDate(
              file.upload_date,
              timezone,
              use24HourTime,
            )}
          />
          <InfoLabel
            label="Last posted"
            value={
              file.last_posted === "never"
                ? file.last_posted
                : makeShortFormatDate(file.last_posted, timezone, use24HourTime)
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
              <InfoLabel label="Codec" value={file.video.codec.toUpperCase()} />
            </>
          )}
        </Stack>
      </Stack>
      <Stack spacing={3}>
        <Text fontWeight={"medium"} color={titleTextColor}>
          Classification
        </Text>
        <FileContentClassificationInlineSelect
          file={file}
          updateFile={updateFile}
          size={isDesktop ? "sm" : "md"}
        />
      </Stack>
      <Stack zIndex={"2"}>
        <Text fontWeight={"medium"} color={titleTextColor}>
          Tags
        </Text>
        <FileTagSelectionMultiSelect
          file={file}
          allTags={allTags ?? []}
          onAddTag={onAddTag}
          onDeleteTag={onDeleteTag}
          size={isDesktop ? "sm" : "md"}
        />
      </Stack>
      <Stack>
        <Text fontWeight={"medium"} color={titleTextColor}>
          Comment
        </Text>
        <HStack mt="2" justify={"space-between"} align={"center"}>
          <FileCommentEditable
            file={file}
            updateFile={updateFile}
            size={isDesktop ? "sm" : "md"}
          />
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
  );
}

interface InfoLabelProps {
  label: string;
  value: string;
}

function InfoLabel(props: InfoLabelProps) {
  const { label, value } = props;

  const titleTextColor = useColorModeValue("gray.900", "gray.100");
  const dividerColor = useColorModeValue("gray.200", "gray.700");

  return (
    <HStack
      pb="3"
      borderBottom={"1px"}
      color={dividerColor}
      justify={"space-between"}
      align={"center"}
    >
      <Text fontSize={"sm"} fontWeight={"medium"} color="gray.500">
        {label}
      </Text>
      <Text fontSize={"sm"} fontWeight={"medium"} color={titleTextColor}>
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
