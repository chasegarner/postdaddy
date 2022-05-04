import {
  Box,
  Button,
  CloseButton,
  Container,
  Flex,
  Icon,
  Square,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import * as React from "react";
import { FiInfo } from "react-icons/fi";

interface Props {
  title: string;
  description: string;
  allowClose: boolean;
  buttonTitle?: string;
  buttonOnClick?: () => void;
}

export const Banner = (props: Props) => {
  const [isVisible, setVisible] = React.useState(true);
  const isMobile = useBreakpointValue({ base: true, md: false });
  return (
    (isVisible && (
      <Box width={"100%"} pb={{ base: "3", md: "6" }}>
        <Box
          bg="bg-accent"
          color="on-accent"
          px={{ base: "4", md: "3" }}
          py={{ base: "4", md: "2.5" }}
          position="relative"
          borderRadius="xl"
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
                <Square size="12" bg="bg-accent-subtle" borderRadius="md">
                  <Icon as={FiInfo} boxSize="6" />
                </Square>
              )}
              <Stack
                direction={{ base: "column" }}
                spacing={{ base: "0" }}
                pe={{ base: "4" }}
              >
                <Text fontWeight="medium">{props.title}</Text>
                <Text fontSize={"sm"} color="on-accent-muted">
                  {props.description}
                </Text>
              </Stack>
            </Stack>
            <Stack
              direction={{ base: "column", sm: "row" }}
              spacing={{ base: "3", sm: "2" }}
              align={{ base: "stretch", sm: "center" }}
            >
              {props.buttonTitle && props.buttonOnClick && (
                <Button
                  size="sm"
                  color={"bg-surface"}
                  variant="ghost"
                  isFullWidth
                  onClick={() => props.buttonOnClick?.()}
                >
                  {props.buttonTitle}
                </Button>
              )}
              {props.allowClose && (
                <CloseButton
                  onClick={() => setVisible(false)}
                  display={{ base: "none", sm: "inline-flex" }}
                />
              )}
            </Stack>
          </Stack>
        </Box>
      </Box>
    )) ||
    null
  );
};
