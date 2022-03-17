import {
  Box,
  Button,
  Divider,
  Flex,
  Heading,
  HStack,
  Stack,
  Text,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import * as React from "react";
import { HiDownload, HiPlus } from "react-icons/hi";

export const MainContent = () => {
  return (
    <Flex direction="column" align="stretch" minH="100vh">
      <Box bg={mode("gray.50", "gray.800")} px="8" pt="8">
        <Box maxW="7xl" mx="auto">
          <Flex
            direction={{ base: "column", md: "row" }}
            justify="space-between"
            align="flex-start"
            mb="10"
          >
            <Stack mb={{ base: "4", md: "0" }}>
              <Heading size="lg">My Content</Heading>
              <Text color={mode("gray.500", "gray.300")} fontSize="sm">
                (42 Forms)
              </Text>
            </Stack>

            <HStack spacing={{ base: "2", md: "4" }}>
              <Button
                bg={mode("white", "inherit")}
                variant="outline"
                leftIcon={<HiDownload />}
                fontSize="sm"
              >
                Import Content from CSV
              </Button>
              <Button colorScheme="blue" leftIcon={<HiPlus />} fontSize="sm">
                New Content
              </Button>
            </HStack>
          </Flex>
        </Box>
      </Box>
      <Box pos="relative" zIndex={0}>
        <Divider
          borderBottomWidth="2px"
          opacity={1}
          borderColor={mode("gray.100", "gray.700")}
        />
      </Box>
      <Box px="8" flex="1">
        <Box maxW="7xl" mx="auto">
          This is where the content goes...
        </Box>
      </Box>
    </Flex>
  );
};
