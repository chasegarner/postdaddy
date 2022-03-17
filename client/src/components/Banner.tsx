import {
  Box,
  CloseButton,
  Container,
  Icon,
  Square,
  Stack,
  Text,
  useBreakpointValue,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import * as React from "react";
import { FiInfo } from "react-icons/fi";

interface Props {
  title: string;
  description: string;
  isVisible: boolean;
  onClick: () => void;
}

export const Banner = (props: Props) => {
  const isMobile = useBreakpointValue({ base: true, md: false });
  return (
    <Container
      display={props.isVisible ? "block" : "none"}
      as="section"
      pt={{ base: "4", md: "8" }}
      pb={{ base: "12", md: "24" }}
    >
      <Box
        bg={mode("gray.50", "gray.700")}
        px={{ base: "4", md: "3" }}
        py={{ base: "4", md: "2.5" }}
        position="relative"
        boxShadow="lg"
        borderRadius="xl"
        borderColor={mode("gray.200", "gray.700")}
        borderWidth="1px"
      >
        <CloseButton
          display={{ sm: "none" }}
          position="absolute"
          right="2"
          top="2"
        />
        <Stack
          direction={{ base: "column", sm: "row" }}
          justify="space-between"
          spacing={{ base: "3", md: "2" }}
          pb="0.5"
        >
          <Stack
            spacing="4"
            direction={{ base: "column", md: "row" }}
            align={{ base: "start", md: "center" }}
          >
            {!isMobile && (
              <Square
                size="12"
                bg={mode("gray.100", "gray.600")}
                borderRadius="md"
              >
                <Icon as={FiInfo} boxSize="6" />
              </Square>
            )}
            <Stack
              direction={{ base: "column", md: "row" }}
              spacing={{ base: "0.5", md: "1.5" }}
              pe={{ base: "4", sm: "0" }}
            >
              <Text fontWeight="medium" color="emphasized">
                {props.title}
              </Text>
              <Text>{props.description}</Text>
            </Stack>
          </Stack>
          <Stack
            direction={{ base: "column", sm: "row" }}
            spacing={{ base: "3", sm: "2" }}
            align={{ base: "stretch", sm: "center" }}
          >
            <CloseButton
              onClick={props.onClick}
              display={{ base: "none", sm: "inline-flex" }}
            />
          </Stack>
        </Stack>
      </Box>
    </Container>
  );
};

export default Banner;
