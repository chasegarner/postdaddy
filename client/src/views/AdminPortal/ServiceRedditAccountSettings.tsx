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
import { HeadingGroup } from "@/views/UserSettings/HeadingGroup";
import { Card } from "@/components/Card";
import {
  ServiceRedditAccountType,
  connectServiceRedditAccount,
  deleteRedditServiceAccount,
  getRedditServiceAccountNames,
} from "@/api/admin";
import {
  NotificationType,
  showNotification,
  showErrorNotification,
} from "@/context/NotificationContext";
import { useIsDesktop } from "@/hooks/desktop";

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
      showNotification(
        {
          title: "Service Account Deleted",
          description: `Deleted account for service account type "${type}"`,
          type: NotificationType.Success,
          hasClose: true,
        },
        toast,
      );
    } else {
      showErrorNotification(toast, "Deletion Failed", response);
    }
  };

  return (
    <Stack as="section" spacing="6">
      <HeadingGroup
        description="Assign accounts for indexing Reddit."
        size="xs"
        title="Indexing Accounts"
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
                direction={isDesktop ? "row" : "column"}
                justify="space-between"
                spacing={4}
              >
                <Stack spacing="0.5">
                  <Text color="emphasized" fontWeight="medium">
                    Main Account
                  </Text>
                  <Text color="muted" fontSize="sm">
                    Account used to perform all Reddit indexing and NSFW
                    subreddit autocomplete.
                  </Text>
                </Stack>
                <ConnectStack
                  deleteAccount={deleteAccount}
                  value={serviceRedditAccounts.indexing}
                  valueName="indexing"
                />
              </Stack>
              <Divider />
              <Stack
                direction={isDesktop ? "row" : "column"}
                justify="space-between"
                spacing="4"
              >
                <Stack spacing="0.5">
                  <Text color="emphasized" fontWeight="medium">
                    SFW Account
                  </Text>
                  <Text color="muted" fontSize="sm">
                    Account used to perform SFW subreddit autocomplete.
                  </Text>
                </Stack>
                <ConnectStack
                  deleteAccount={deleteAccount}
                  value={serviceRedditAccounts.indexing_sfw}
                  valueName="indexing_sfw"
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
    <HStack justify="space-between" spacing={6}>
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
          <Text fontWeight="semibold">{anonymizeAccountName(props.value)}</Text>
          <Button
            colorScheme="red"
            isLoading={loading}
            onClick={async () => {
              setLoading(true);
              await props.deleteAccount(props.valueName);
              setLoading(false);
            }}
            size={isDesktop ? "md" : "sm"}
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
    window.location.href = response.redirect_uri;
  } else {
    setLoading(false);
    showErrorNotification(toast, "Could not connect Reddit account.", response);
  }
}

function anonymizeAccountName(accountName: string): string {
  const length = accountName.length;

  if (length <= 4) {
    return accountName.slice(0, 2) + "*".repeat(3);
  }

  return accountName.slice(0, 3) + "*".repeat(3);
}
