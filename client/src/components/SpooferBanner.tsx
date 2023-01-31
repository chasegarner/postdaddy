import {
  Box,
  BoxProps,
  Button,
  CloseButton,
  Container,
  Icon,
  Square,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import * as React from "react";
import { FiInfo } from "react-icons/fi";
import {
  useContextDispatch,
  reloadUserInfo,
  useApplicationContext,
} from "../context/UserInfoContext";
import { clearAllSpoofing } from "../team";

interface Props extends BoxProps {}

export const SpooferBanner = (props: Props) => {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false }
  );
  const spoofedUser = useApplicationContext().user;
  const contextDispatch = useContextDispatch();

  const [loading, setLoading] = React.useState(false);

  async function resetSpoof() {
    clearAllSpoofing();
    await reloadUserInfo(contextDispatch, true);
  }

  const nameOfUser = spoofedUser.name;
  const identity =
    spoofedUser.name !== ""
      ? `${nameOfUser} (${spoofedUser.email})`
      : spoofedUser.email;

  return (
    <Box bg="yellow.500" color="on-accent" width={"100%"} {...props}>
      <Container py={{ base: "4", md: "2.5" }} position="relative">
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
              direction={{ base: "column", md: "row" }}
              spacing={{ base: "0.5", md: "1.5" }}
              pe={{ base: "4", sm: "0" }}
            >
              <Text fontWeight="medium">Spoofing enabled.</Text>
              <Text color="on-accent-muted">Spoofing as {identity}</Text>
            </Stack>
          </Stack>
          <Stack
            direction={{ base: "column", sm: "row" }}
            spacing={{ base: "3", sm: "2" }}
            align={{ base: "stretch", sm: "center" }}
          >
            <Button
              variant="primary-on-accent"
              isLoading={loading}
              onClick={async () => {
                setLoading(true);
                await resetSpoof();
                setLoading(false);
              }}
            >
              Return to primary account
            </Button>
          </Stack>
        </Stack>
      </Container>
    </Box>
  );
};
