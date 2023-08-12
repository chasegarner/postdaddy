import {
  HStack,
  Icon,
  IconButton,
  Link,
  ListItem,
  Skeleton,
  Stack,
  Text,
  UnorderedList,
  useColorModeValue,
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
import { FaCheckCircle } from "react-icons/fa";
import { useActionModal } from "../../../components/ActionDialog";
import { DateTime } from "luxon";
import { useDatePreferences } from "../../../context/UserInfoContext";
import { truncateStringWithEllipsis } from "../../../utils";
import { useIsDesktop } from "../../../hooks/desktop";

export function ImportHistoryCard() {
  const { showModal } = useActionModal();
  const toast = useToast();
  const [openImportSessions, setOpenImportSessions] = React.useState<
    BulkImportSession[] | undefined | "failed"
  >();

  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();
  const dividerColor = useColorModeValue("gray.200", "gray.700");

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
    <Card height={{ base: "inherit", lg: "100%" }}>
      <Stack height="100%">
        {openImportSessions === undefined && (
          <Stack pt={2} spacing={4}>
            <Skeleton height={6} />
            <Skeleton height={6} />
            <Skeleton height={6} />
          </Stack>
        )}
        {openImportSessions !== "failed" &&
          openImportSessions !== undefined &&
          openImportSessions.length === 0 && (
            <Stack
              direction={{ base: "row", lg: "column" }}
              py={{ base: 6, lg: 0 }}
              spacing={"6"}
              height={"100%"}
              flex={1}
              align={"center"}
              justify={"center"}
            >
              <Icon
                color={"chakra-subtle-bg"}
                boxSize={"20"}
                as={FaCheckCircle}
              />
              <Text fontSize={"lg"} color="chakra-placeholder-color">
                No pending imports.
              </Text>
            </Stack>
          )}
        {openImportSessions !== "failed" &&
          openImportSessions !== undefined && (
            <UnorderedList spacing={0}>
              {openImportSessions.map((session) => (
                <ListItem
                  borderBottom={"1px"}
                  borderColor={dividerColor}
                  pt="3"
                  _first={{
                    pt: "0",
                  }}
                  pb="11px"
                  key={session.import_id}
                >
                  <HStack
                    key={session.import_id}
                    justify={"space-between"}
                    align={"flex-start"}
                  >
                    <Link
                      as={ReactRouterLink}
                      to={
                        Paths.ImportPostsConfirm +
                        `?session=${session.import_id}`
                      }
                    >
                      <Stack spacing={0}>
                        <Text title={session.from_filename}>
                          {truncateStringWithEllipsis(
                            session.from_filename,
                            isDesktop ? 30 : 24,
                          )}
                        </Text>
                        <Text fontSize={"xs"} color="chakra-placeholder-color">
                          {makeDateString(
                            session.upload_date,
                            timezone,
                            use24HourTime,
                          )}
                        </Text>
                      </Stack>
                    </Link>
                    <IconButton
                      variant={isDesktop ? "ghost" : undefined}
                      icon={<FiTrash2 />}
                      size={"md"}
                      aria-label={`Delete import ${session.from_filename}`}
                      onClick={() =>
                        showModal({
                          title: "Delete Import Session",
                          actionButtonText: "Delete",
                          cancelButtonText: "Keep",
                          actionButtonProps: { colorScheme: "red" },
                          children: (
                            <Stack>
                              <Text>
                                Delete import session from file{" "}
                                <b>{session.from_filename}</b>?
                              </Text>
                              {session.last_modified !==
                                session.upload_date && (
                                <Text>
                                  Posts have been edited since upload.
                                </Text>
                              )}
                              <Text>All unscheduled posts will be lost.</Text>
                            </Stack>
                          ),
                          action: async (close, setLoading) => {
                            setLoading(true);
                            const [success, response] =
                              await deleteImportSession(session.import_id);
                            if (success) {
                              generateNotification(
                                {
                                  title: "Deleted saved import session.",
                                  description: `Removed session from file ${truncateStringWithEllipsis(
                                    session.from_filename,
                                    25,
                                  )} successfully.`,
                                  type: NotificationType.Success,
                                  hasClose: true,
                                },
                                toast,
                              );
                              close();
                              await getSessions();
                            } else {
                              showApiError(
                                toast,
                                "Failed to delete import session.",
                                response,
                              );
                            }
                            setLoading(false);
                          },
                        })
                      }
                    />
                  </HStack>
                </ListItem>
              ))}
            </UnorderedList>
          )}
      </Stack>
    </Card>
  );
}

function makeDateString(
  iso_date: string,
  timezone: string | undefined,
  use24HourTime: boolean,
) {
  const userLang = navigator.language;
  return DateTime.fromISO(iso_date)
    .setZone(timezone)
    .setLocale(userLang)
    .toLocaleString({
      year: "numeric",
      day: "numeric",
      month: "numeric",
      hour: "numeric",
      minute: "numeric",
      hour12: !use24HourTime,
    });
}
