import {
  Button,
  Divider,
  HStack,
  Spinner,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import React from "react";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { Card } from "../../components/Card";
import {
  ServiceRedditAccountType,
  connectServiceRedditAccount,
  deleteRedditServiceAccount,
  getRedditServiceAccountNames,
} from "../../api/admin";
import {
  NotificationType,
  generateNotification,
  showApiError,
} from "../../context/NotificationContext";
import { useIsDesktop } from "../../hooks/desktop";

export function ServiceRedditAccountSettings() {
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const [serviceRedditAccounts, setServiceRedditAccounts] = React.useState<
    Record<ServiceRedditAccountType, string | null> | "error" | undefined
  >();

  React.useEffect(() => {
    loadServiceRedditAccounts();
  }, []);

  const loadServiceRedditAccounts = async () => {
    const [success, response] = await getRedditServiceAccountNames();

    if (success) {
      setServiceRedditAccounts(response.accounts);
    } else {
      setServiceRedditAccounts("error");
    }
  };

  const deleteAccount = async (type: ServiceRedditAccountType) => {
    const [success, response] = await deleteRedditServiceAccount(type);

    if (success) {
      await loadServiceRedditAccounts();
      generateNotification(
        {
          title: "Service Account Deleted",
          description: `Deleted account for service account type "${type}"`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
    } else {
      showApiError(toast, "Deletion Failed", response);
    }
  };

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        title="Indexing Accounts"
        description="Assign accounts for indexing Reddit."
        size={"xs"}
      />
      <Card>
        {serviceRedditAccounts === undefined && <Spinner />}
        {serviceRedditAccounts === "error" && (
          <Text color="red.500">Error loading service Reddit accounts.</Text>
        )}
        {serviceRedditAccounts !== "error" &&
          serviceRedditAccounts !== undefined && (
            <Stack spacing={6}>
              <Stack
                spacing={4}
                direction={isDesktop ? "row" : "column"}
                justify={"space-between"}
              >
                <Stack spacing={"0.5"}>
                  <Text color="emphasized" fontWeight="medium">
                    Main Account
                  </Text>
                  <Text fontSize={"sm"} color="muted">
                    Account used to perform all Reddit indexing and NSFW
                    subreddit autocomplete.
                  </Text>
                </Stack>
                <ConnectStack
                  value={serviceRedditAccounts.indexing}
                  valueName="indexing"
                  deleteAccount={deleteAccount}
                />
              </Stack>
              <Divider />
              <Stack
                spacing={"4"}
                direction={isDesktop ? "row" : "column"}
                justify={"space-between"}
              >
                <Stack spacing={"0.5"}>
                  <Text color="emphasized" fontWeight="medium">
                    SFW Account
                  </Text>
                  <Text fontSize={"sm"} color="muted">
                    Account used to perform SFW subreddit autocomplete.
                  </Text>
                </Stack>
                <ConnectStack
                  value={serviceRedditAccounts.indexing_sfw}
                  valueName="indexing_sfw"
                  deleteAccount={deleteAccount}
                />
                D
              </Stack>
            </Stack>
          )}
      </Card>
    </Stack>
  );
}

interface ConnectStackProps {
  valueName: ServiceRedditAccountType;
  value: string | null;
  deleteAccount: (type: ServiceRedditAccountType) => Promise<void>;
}

function ConnectStack(props: ConnectStackProps) {
  const toast = useToast();
  const isDesktop = useIsDesktop();

  const [loading, setLoading] = React.useState(false);

  return (
    <HStack justify={"space-between"} spacing={6}>
      {props.value === null && (
        <Button
          isLoading={loading}
          onClick={() => addRedditAccount(props.valueName, setLoading, toast)}
        >
          Connect
        </Button>
      )}
      {props.value !== null && (
        <>
          <Text fontWeight={"semibold"}>{props.value}</Text>
          <Button
            size={isDesktop ? "md" : "sm"}
            isLoading={loading}
            colorScheme="red"
            onClick={async () => {
              setLoading(true);
              await props.deleteAccount(props.valueName);
              setLoading(false);
            }}
          >
            Delete
          </Button>
        </>
      )}
    </HStack>
  );
}

async function addRedditAccount(
  type: ServiceRedditAccountType,
  setLoading: (loading: boolean) => void,
  toast: ReturnType<typeof useToast>,
) {
  setLoading(true);
  const [success, response] = await connectServiceRedditAccount(type);

  if (success) {
    window.location = response.redirect_uri as unknown as Location;
  } else {
    setLoading(false);
    showApiError(toast, "Could not connect Reddit account.", response);
  }
}
