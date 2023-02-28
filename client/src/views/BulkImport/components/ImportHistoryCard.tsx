import {
  HStack,
  IconButton,
  Link,
  Skeleton,
  Stack,
  Text,
  useToast,
} from "@chakra-ui/react";
import { Link as ReactRouterLink } from "react-router-dom";
import React from "react";
import { Card } from "../../../components/Card";
import { FiTrash2 } from "react-icons/fi";
import {
  BulkImportSession,
  deleteImportSession,
  getOpenImportSessions,
} from "../../../api/bulk";
import {
  generateNotification,
  NotificationType,
  showApiError,
} from "../../../context/NotificationContext";
import { Paths } from "../../../routes";

export function ImportHistoryCard() {
  const toast = useToast();
  const [openImportSessions, setOpenImportSessions] = React.useState<
    BulkImportSession[] | undefined | "failed"
  >();

  React.useEffect(() => {
    getSessions();
  }, []);

  async function getSessions() {
    const [success, response] = await getOpenImportSessions();
    if (success) {
      setOpenImportSessions(response.sessions);
    } else {
      setOpenImportSessions("failed");
    }
  }

  return (
    <Card height={"100%"}>
      <Stack>
        <Text fontWeight={"medium"}>Incomplete Imports</Text>
        {openImportSessions === undefined && (
          <Stack pt={2} spacing={4}>
            <Skeleton height={6} />
            <Skeleton height={6} />
            <Skeleton height={6} />
          </Stack>
        )}
        {openImportSessions !== "failed" &&
          openImportSessions !== undefined &&
          openImportSessions.map((session) => (
            <HStack key={session.import_id}>
              <Link
                as={ReactRouterLink}
                to={Paths.ImportPostsConfirm + `?session=${session.import_id}`}
              >
                {session.from_filename} - {session.upload_date}
              </Link>
              <IconButton
                variant={"ghost"}
                icon={<FiTrash2 />}
                size={"xs"}
                aria-label={`Delete import ${session.from_filename}`}
                onClick={async () => {
                  const [success, response] = await deleteImportSession(
                    session.import_id
                  );
                  if (success) {
                    generateNotification(
                      {
                        title: "Incomplete import removed.",
                        description: `Removed import successfully.`,
                        type: NotificationType.Success,
                        hasClose: true,
                      },
                      toast
                    );
                    await getSessions();
                  } else {
                    showApiError(
                      toast,
                      "Failed to delete import session.",
                      response
                    );
                  }
                }}
              />
            </HStack>
          ))}
      </Stack>
    </Card>
  );
}
