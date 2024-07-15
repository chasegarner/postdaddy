import React from "react";
import { ContentFile, ContentResolution } from "../../api/content";
import {
  AspectRatio,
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
import { useDatePreferences } from "../../context/ApplicationStateContext";
import { FileContentClassificationInlineSelect } from "./components/FileContentClassificationInlineSelect";
import { FileCommentEditable } from "./components/FileCommentEditable";
import { FileTagSelectionMultiSelect } from "./components/FileTagSelectionMultiSelect";
import { RenameFileModal } from "./RenameFileModal";
import { useIsDesktop } from "../../hooks/desktop";
import { BsPencilSquare } from "react-icons/bs";
import { Paths } from "../../routes";
import { useNavigate } from "react-router-dom";
import { formatBytes } from "../../utilities/string";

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
  const {
    files,
    allTags,
    onDeleteFile,
    onAddTag,
    onDeleteTag,
    updateFile,
    filenameTruncateLength,
  } = props;
  const { pushModal } = useActionModal();
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();
  const navigate = useNavigate();

  const titleTextColor = useColorModeValue("gray.900", "gray.100");
  const labelTextColor = useColorModeValue("gray.500", "gray.500");
  const iconButtonColor = useColorModeValue("gray.400", "gray.600");

  if (files.length === 0) {
    return null;
  }

  const truncateAt = filenameTruncateLength ?? 21;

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

  return (
    <Stack pb="16" position="relative" spacing="6">
      <Stack spacing="4">
        {file.type === "image" && (
          <AspectRatio ratio={10 / 7}>
            <NsfwAwareImage
              boxProps={{ borderRadius: "lg" }}
              imageProps={{ borderRadius: "lg" }}
              nsfw={file.classification !== "sfw"}
              src={file.preview_url}
            />
          </AspectRatio>
        )}
        {(file.type === "video" || file.type === "animation") && (
          <NsfwAwareVideo
            boxProps={{ borderRadius: "lg" }}
            nsfw={file.classification !== "sfw"}
            src={file.preview_url}
          />
        )}
        <HStack align="center" justify="space-between">
          <Stack flex={1} spacing={0}>
            <HStack align="center" justify="space-between">
              <Text
                as="h2"
                color={titleTextColor}
                fontSize="lg"
                fontWeight="medium"
              >
                {file.filename.length > truncateAt
                  ? `${file.filename.slice(0, Math.max(0, truncateAt))}...`
                  : file.filename}
              </Text>
              <HStack spacing={0}>
                {isDesktop && (
                  <Tooltip label="Rename" placement="left">
                    <IconButton
                      aria-label={`Rename ${file.filename}`}
                      color={iconButtonColor}
                      icon={<FaEdit />}
                      onClick={() =>
                        pushModal(RenameFileModal, {
                          initialValue: file.filename,
                          file,
                          onUpdate: updateFile,
                          setFileLoading: (value: boolean) => {},
                        })
                      }
                      size="sm"
                      variant="ghost"
                    />
                  </Tooltip>
                )}
                <Tooltip label="Copy filename" placement="left">
                  <IconButton
                    aria-label={`Copy filename for ${file.filename}`}
                    color={iconButtonColor}
                    icon={<FaRegCopy />}
                    onClick={() => navigator.clipboard.writeText(file.filename)}
                    size="sm"
                    variant="ghost"
                  />
                </Tooltip>
              </HStack>
            </HStack>
            <Text color={labelTextColor} fontSize="sm" fontWeight="medium">
              {formatBytes(file.size)}
            </Text>
          </Stack>
        </HStack>
      </Stack>
      {showGifWarning && (
        <HStack spacing="4">
          <Icon as={FaExclamationTriangle} color="muted" />
          <Text color="muted" fontSize="sm">
            This GIF is larger than 100MB. It will be uploaded as a video.
          </Text>
        </HStack>
      )}
      {showAdultVideoTruncationWarning && (
        <HStack spacing="4">
          <Icon as={FaExclamationTriangle} color="muted" />
          <Text color="muted" fontSize="sm">
            This video is longer than 1 minute. Only the first minute will be
            uploaded to RedGIFs.
          </Text>
        </HStack>
      )}
      <Button
        colorScheme="blue"
        leftIcon={<BsPencilSquare />}
        onClick={(e) => {
          e.stopPropagation();
          navigate(`${Paths.CreatePost}?content=${file.id}`);
        }}
        size="md"
      >
        Create Post
      </Button>
      <Stack>
        <Text color={titleTextColor} fontWeight="medium">
          File Info
        </Text>
        <Divider />
        <Stack pt="1" spacing="3">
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
        <Text color={titleTextColor} fontWeight="medium">
          Classification
        </Text>
        <FileContentClassificationInlineSelect
          file={file}
          size={isDesktop ? "sm" : "md"}
          updateFile={updateFile}
        />
      </Stack>
      <Stack zIndex="2">
        <Text color={titleTextColor} fontWeight="medium">
          Tags
        </Text>
        <FileTagSelectionMultiSelect
          allTags={allTags ?? []}
          file={file}
          onAddTag={onAddTag}
          onDeleteTag={onDeleteTag}
          size={isDesktop ? "sm" : "md"}
        />
      </Stack>
      <Stack>
        <Text color={titleTextColor} fontWeight="medium">
          Comment
        </Text>
        <HStack align="center" justify="space-between" mt="0">
          <FileCommentEditable
            file={file}
            size={isDesktop ? "sm" : "md"}
            updateFile={updateFile}
          />
        </HStack>
      </Stack>
      <Stack spacing={3}>
        <Button
          leftIcon={<FaFileDownload />}
          onClick={(e) => {
            e.stopPropagation();
            window.open(file.original_url);
          }}
          size="md"
        >
          Download
        </Button>
        <Button
          colorScheme="red"
          leftIcon={<FaTrashAlt />}
          onClick={() => {
            pushModal(FileDeleteModal, {
              file,
              onDelete: () => onDeleteFile(file),
            });
          }}
          size="md"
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
      align="center"
      borderBottom="1px"
      color={dividerColor}
      justify="space-between"
      pb="3"
    >
      <Text color="gray.500" fontSize="sm" fontWeight="medium">
        {label}
      </Text>
      <Text color={titleTextColor} fontSize="sm" fontWeight="medium">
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

  const hoursFormat = hours < 10 ? `0${hours}` : hours;
  const minutesFormat = minutes < 10 ? `0${minutes}` : minutes;
  const secondsFormat = seconds < 10 ? `0${seconds}` : seconds;

  return `${hoursFormat}:${minutesFormat}:${secondsFormat}`;
}
