import {
  Badge,
  Box,
  ButtonGroup,
  Heading,
  HStack,
  IconButton,
  Skeleton,
  SkeletonText,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import { ReusableContent } from "../../model/posts";
import { ImageWithOverlay } from "./ImageWithOverlay";

interface Props {
  content?: ReusableContent; // Use loadable here, if carrying on with that
}

export function Header(props: Props) {
  const isLoaded = props.content !== undefined;
  return (
    <Stack
      direction={{ base: "column", md: "row" }}
      spacing={{ base: "6", md: "10" }}
    >
      ]{" "}
      <Stack
        direction={{ base: "column", md: "row" }}
        spacing={{ base: "6", md: "10" }}
      >
        <Skeleton isLoaded={isLoaded}>
          <ImageWithOverlay
            spacing="4"
            title="Content title"
            src="https://i.pinimg.com/originals/aa/09/2a/aa092a8263d2a3ed8d8381442a41781c.jpg"
            alt="Lovely Image"
          />
        </Skeleton>
        <Box>
          <Stack spacing="8">
            <Stack spacing="4">
              <HStack justify={"space-between"}>
                <Skeleton isLoaded={isLoaded}>
                  <Heading isTruncated size="md" fontWeight="medium">
                    {props.content?.content_title ?? "Placeholder text..."}
                  </Heading>
                </Skeleton>
                {isLoaded && (
                  <ButtonGroup>
                    <IconButton
                      icon={<FiEdit2 fontSize="1.25rem" />}
                      aria-label="edit"
                    />
                    <IconButton
                      icon={<FiTrash2 fontSize="1.25rem" />}
                      aria-label="delete"
                    />
                  </ButtonGroup>
                )}
              </HStack>
              <SkeletonText isLoaded={isLoaded}>
                <Text color={useColorModeValue("gray.600", "gray.400")}>
                  With a sleek design and a captivating essence, this is a
                  modern Classic made for every occasion.
                </Text>
              </SkeletonText>
            </Stack>
          </Stack>
        </Box>
      </Stack>
    </Stack>
  );
}
