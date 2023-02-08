import { Flex, Text, useColorModeValue } from "@chakra-ui/react";
import React from "react";
import { useApplicationContext } from "../../../context/UserInfoContext";
import { formatBytes } from "../../../utils";

export function AppContextFileStatusBar() {
  const appContext = useApplicationContext();

  const fileCount = appContext.context.file_stats.count;
  const usedBytes = appContext.context.file_stats.size;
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
    <Flex
      borderTop={"1px"}
      borderTopColor={useColorModeValue("gray.300", "gray.700")}
      bg={useColorModeValue("gray.100", "gray.900")}
      direction={"column"}
      py="3"
    >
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
    </Flex>
  );
}
