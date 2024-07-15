import {
  Badge,
  Box,
  Center,
  Flex,
  HStack,
  Heading,
  Icon,
  Spinner,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import {
  ColumnDef,
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import React from "react";
import { UserReferralInfo } from "@/api/internal_analytics";
import { useDatePreferences } from "@/context/ApplicationStateContext";
import { useIsDesktop } from "@/hooks/desktop";
import { FaExclamationTriangle } from "react-icons/fa";
import { makeShortFormatDate } from "@/utilities/date";

import { UAParser } from "ua-parser-js";
import { UserAgentDataRow } from "./UserAgentDataRow";
import { ReferralsTableBase } from "./ReferralsTableBase";
import {
  CampaignType,
  MediumType,
  ReferralSource,
  knownCampaignTypesToUserFriendlyName,
  knownMediumTypesToUserFriendlyName,
  knownReferralTypesToUserFriendlyName,
} from "@/views/InternalAnalytics/types";
import {
  getCountryName,
  getFlagForCountry,
} from "@/views/InternalAnalytics/common";

interface Props {
  referrals: UserReferralInfo[] | undefined;
  hasError: boolean;
  lastColumnControls?: (
    referral: UserReferralInfo,
    index: number,
  ) => React.ReactNode;
}

const userAgentParser = new UAParser();

export function ReferralsTableView(props: Props) {
  const { referrals, hasError, lastColumnControls } = props;
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();

  const tableBoxShadow = useColorModeValue("sm", "sm-dark");

  const columnHelper = React.useMemo(
    () => createColumnHelper<UserReferralInfo>(),
    [],
  );

  const tableColumns: ColumnDef<any, any>[] = React.useMemo(() => {
    const columns: ColumnDef<any, any>[] = [
      columnHelper.accessor("timestamp", {
        header: () => "User",
        cell: (info) => (
          <Stack spacing={1}>
            <HStack>
              {getFlagForCountry(info.row.original.sign_up.location?.country)}
              <Text
                fontSize="sm"
                fontWeight="semibold"
                textDecoration={
                  info.row.original.account_deletion === undefined
                    ? undefined
                    : "line-through"
                }
              >
                {info.row.original.email_address}
              </Text>
            </HStack>
            <Text>{formatLocation(info.row.original.sign_up.location)}</Text>
            <HStack>
              <Text color="muted" fontWeight="medium" fontSize="xs">
                {makeShortFormatDate(info.getValue(), timezone, use24HourTime)}
              </Text>
              {info.row.original.sign_up.using_social && (
                <Badge colorScheme="blue" size="xs">
                  Social
                </Badge>
              )}
              {info.row.original.sign_up.location?.is_anonymous && (
                <Badge colorScheme="purple" size="xs">
                  VPN
                </Badge>
              )}
              {info.row.original.sign_up.location?.using_proxy && (
                <Badge size="xs">Proxy</Badge>
              )}
            </HStack>
          </Stack>
        ),
      }),
      columnHelper.accessor("sign_up.user_agent", {
        header: () => "Device Info",
        cell: (info) => {
          const userAgentString = info.row.original.sign_up.user_agent;
          if (userAgentString) {
            userAgentParser.setUA(userAgentString);
          }
          const data = userAgentString
            ? userAgentParser.getResult()
            : undefined;
          const screenDetails = info.row.original.sign_up.screen_size;
          return (
            <Stack spacing={1}>
              <UserAgentDataRow data={data} />
              <Text>
                {info.row.original.sign_up.language},{" "}
                {info.row.original.sign_up.timezone}
              </Text>
              {screenDetails && (
                <Text color="muted" fontWeight="medium" fontSize="xs">
                  {screenDetails.width}x{screenDetails.height},{" "}
                  {screenDetails.ratio}x
                </Text>
              )}
            </Stack>
          );
        },
      }),
      columnHelper.accessor("sign_up.source", {
        header: () => "Source",
        cell: (info) => {
          const medium = info.row.original.sign_up.medium;
          const campaign = info.row.original.sign_up.campaign;
          return (
            <Stack spacing={1}>
              <Text fontWeight="semibold">
                {knownReferralTypesToUserFriendlyName[
                  info.getValue() as ReferralSource
                ] ?? "Unknown"}
              </Text>
              {medium !== undefined && (
                <Text>
                  {knownMediumTypesToUserFriendlyName[medium as MediumType] ??
                    "Unknown"}
                </Text>
              )}
              {campaign !== undefined && (
                <Text color="muted" fontWeight="medium" fontSize="xs">
                  {knownCampaignTypesToUserFriendlyName[
                    campaign as CampaignType
                  ] ?? campaign}
                </Text>
              )}
            </Stack>
          );
        },
      }),
      columnHelper.accessor("conversion", {
        header: () => "Conversion Status",
        cell: (info) => {
          if (info.getValue() === undefined) {
            const attempts =
              info.row.original.conversion_considered?.times ?? 0;
            return attempts <= 0 ? (
              <Badge variant="subtle" colorScheme="red">
                Cold Lead
              </Badge>
            ) : (
              <Badge variant="subtle" colorScheme="yellow">
                Hot Lead (
                {`${attempts.toLocaleString()} attempt${
                  attempts === 1 ? "" : "s"
                }`}
                )
              </Badge>
            );
          }
          return (
            <Badge variant="subtle" colorScheme="green">
              Converted
            </Badge>
          );
        },
      }),
    ];

    if (lastColumnControls) {
      columns.push(
        columnHelper.display({
          id: "lastColumnControls",
          cell: (props) => {
            const { row } = props;
            return (
              <HStack>{lastColumnControls(row.original, row.index)}</HStack>
            );
          },
        }),
      );
    }

    return columns;
  }, [columnHelper, timezone, use24HourTime]);

  const table = useReactTable({
    data: referrals ?? [],
    columns: tableColumns,
    getCoreRowModel: getCoreRowModel(),
    enableRowSelection: true,
    enableMultiRowSelection: false,
  });

  const errorTriangleColor = useColorModeValue("yellow.400", "yellow.500");

  if (hasError) {
    return (
      <Center pt={4} flex={1}>
        <Stack align="center" justify="center">
          <Icon
            mb={1}
            as={FaExclamationTriangle}
            boxSize="10"
            color={errorTriangleColor}
          />
          <Heading size={isDesktop ? "sm" : "xs"} textAlign="center">
            Failed to load referrals
          </Heading>
          <Text fontSize={isDesktop ? "lg" : "md"} textAlign="center">
            See logs for info.
          </Text>
        </Stack>
      </Center>
    );
  }

  if (referrals === undefined) {
    return (
      <Center pt={4} flex={1}>
        <Spinner mt={isDesktop ? undefined : 10} size="xl" />
      </Center>
    );
  }

  if (referrals.length === 0) {
    return <Text>No referrals for the selected time period</Text>;
  }

  return (
    <Box
      bg="bg-surface"
      boxShadow={{ base: "none", md: tableBoxShadow }}
      p={2}
      rounded="lg"
    >
      <Flex direction="column" flex={1} height="100%" overflowY="scroll">
        <Flex direction="column" overflowX="auto">
          {referrals?.length !== 0 && (
            <ReferralsTableBase stickyHeaders table={table} />
          )}
        </Flex>
      </Flex>
    </Box>
  );
}

function formatLocation(location?: UserReferralInfo["sign_up"]["location"]) {
  if (location === undefined) {
    return null;
  }

  const city = location.city;
  const country = location.country;
  const region = location.region;

  if (region) {
    return `${city}, ${region}, ${getCountryName(country)}`;
  }

  return `${city}, ${getCountryName(country)}`;
}
