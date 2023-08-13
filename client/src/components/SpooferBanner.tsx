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

export function SpooferBanner(props: Props) {
  const isMobile = useBreakpointValue(
    { base: true, md: false },
    { ssr: false },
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
    spoofedUser.name === ""
      ? spoofedUser.email
      : `${nameOfUser} (${spoofedUser.email})`;

  return (
    <Box
      bg="yellow.500"
      color="on-accent"
      width="100%"
      zIndex={1249}
      {...props}
    >
      <Container position="relative" py={{ base: "4", md: "2.5" }}>
        <Stack
          align="center"
          direction={{ base: "column", sm: "row" }}
          justify="space-between"
          spacing={{ base: "3", md: "2" }}
        >
          <Stack
            align={{ base: "start", md: "center" }}
            direction={{ base: "column", md: "row" }}
            spacing="4"
          >
            {!isMobile && (
              <Square bg="bg-accent-subtle" borderRadius="md" size="12">
                <Icon as={FiInfo} boxSize="6" />
              </Square>
            )}
            <Stack
              direction={{ base: "column", md: "row" }}
              pe={{ base: "4", sm: "0" }}
              spacing={{ base: "0.5", md: "1.5" }}
            >
              <Text fontWeight="medium">Spoofing enabled.</Text>
              <Text color="on-accent-muted">Spoofing as {identity}</Text>
            </Stack>
          </Stack>
          <Button
            isLoading={loading}
            onClick={async () => {
              setLoading(true);
              await resetSpoof();
              setLoading(false);
            }}
            variant="primary-on-accent"
          >
            Return to primary account
          </Button>
        </Stack>
      </Container>
    </Box>
  );
}
