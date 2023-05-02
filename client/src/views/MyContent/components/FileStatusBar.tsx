import {
  Center,
  Flex,
  Skeleton,
  Spinner,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { FileStats } from "../../../api/context";
import { useApplicationContext } from "../../../context/UserInfoContext";
import { formatBytes } from "../../../utils";

interface AppContextFileStatusBarProps {
  stats: FileStats | "error" | undefined;
}

export function AppContextFileStatusBar(props: AppContextFileStatusBarProps) {
  const appContext = useApplicationContext();

  if (props.stats === undefined) {
    return (
      <Bar>
        <Center>
          <Skeleton>
            <Text fontSize={"sm"}># files, ## _B used, ## _B available</Text>
          </Skeleton>
        </Center>
      </Bar>
    );
  }

  if (props.stats === "error") {
    return (
      <Bar>
        <Text
          color={useColorModeValue("red.300", "red.700")}
          fontSize={"sm"}
          cursor={"default"}
          userSelect={"none"}
          fontWeight={"medium"}
          align={"center"}
        >
          Error loading file stats
        </Text>
      </Bar>
    );
  }

  const fileCount = props.stats.count;
  const usedBytes = props.stats.size;
  const storageBytes = appContext.subscription.limits.storage_bytes;

  return (
    <FilesStatusBar
      fileCount={fileCount}
      usedBytes={usedBytes}
      storageBytes={storageBytes}
    />
  );
}

interface Props {
  fileCount: number;
  usedBytes: number;
  storageBytes: number | null;
}

function FilesStatusBar(props: Props) {
  const { fileCount, usedBytes, storageBytes } = props;

  const remainingString =
    storageBytes === null
      ? ""
      : `, ${formatBytes(Math.max(storageBytes - usedBytes, 0))} available`;

  return (
    <Bar>
      <Text
        color={useColorModeValue("gray.700", "gray.300")}
        fontSize={"sm"}
        cursor={"default"}
        userSelect={"none"}
        fontWeight={"medium"}
        align={"center"}
      >
        {fileCount} file{fileCount === 1 ? "" : "s"}, {formatBytes(usedBytes)}{" "}
        used{remainingString}
      </Text>
    </Bar>
  );
}

interface BarProps {
  children: React.ReactNode;
}

function Bar(props: BarProps) {
  return (
    <Flex
      borderTop={"1px"}
      borderTopColor={useColorModeValue("gray.300", "gray.700")}
      bg={useColorModeValue("gray.100", "gray.900")}
      direction={"column"}
      py="3"
    >
      {props.children}
    </Flex>
  );
}
