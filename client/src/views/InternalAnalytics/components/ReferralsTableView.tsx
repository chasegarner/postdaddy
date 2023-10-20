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
import { UserReferralInfo } from "../../../api/internal_analytics";
import { useDatePreferences } from "../../../context/UserInfoContext";
import { useIsDesktop } from "../../../hooks/desktop";
import { FaExclamationTriangle } from "react-icons/fa";
import { makeShortFormatDate } from "../../../utilities/date";
import { hasFlag } from "country-flag-icons";
import * as Flags from "country-flag-icons/react/3x2";
import { UAParser } from "ua-parser-js";
import { UserAgentDataRow } from "./UserAgentDataRow";
import { ReferralsTableBase } from "./ReferralsTableBase";

interface Props {
  referrals: UserReferralInfo[] | undefined;
  hasError: boolean;
  isLoading: boolean;
  lastColumnControls?: (
    referral: UserReferralInfo,
    index: number,
  ) => React.ReactNode;
}

const userAgentParser = new UAParser();

export function ReferralsTableView(props: Props) {
  const { referrals, hasError, isLoading, lastColumnControls } = props;
  const { timezone, use24HourTime } = useDatePreferences();
  const isDesktop = useIsDesktop();

  const borderColor = useColorModeValue("gray.200", "gray.700");

  const columnHelper = createColumnHelper<UserReferralInfo>();

  const tableColumns: ColumnDef<any, any>[] = React.useMemo(() => {
    const columns: ColumnDef<any, any>[] = [];

    if (isDesktop) {
      columns.push(
        columnHelper.accessor("timestamp", {
          header: () => "User",
          cell: (info) => (
            <Stack spacing={1}>
              <HStack>
                {getFlagForCountry(info.row.original.sign_up.location?.country)}
                <Text fontSize={"sm"} fontWeight={"semibold"}>
                  {info.row.original.email_address}
                </Text>
              </HStack>
              <Text>{formatLocation(info.row.original.sign_up.location)}</Text>
              <HStack>
                <Text color={"muted"} fontWeight={"medium"} fontSize={"xs"}>
                  {makeShortFormatDate(
                    info.getValue(),
                    timezone,
                    use24HourTime,
                  )}
                </Text>
                {info.row.original.sign_up.using_social && (
                  <Badge colorScheme="blue" size={"xs"}>
                    Social
                  </Badge>
                )}
                {info.row.original.sign_up.location?.is_anonymous && (
                  <Badge colorScheme="purple" size={"xs"}>
                    VPN
                  </Badge>
                )}
                {info.row.original.sign_up.location?.using_proxy && (
                  <Badge size={"xs"}>Proxy</Badge>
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
                <Text color={"muted"} fontWeight={"medium"} fontSize={"xs"}>
                  {info.row.original.sign_up.language},{" "}
                  {info.row.original.sign_up.timezone}
                </Text>
                {screenDetails && (
                  <Text color={"muted"} fontWeight={"medium"} fontSize={"xs"}>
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
                <Text fontWeight={"semibold"}>
                  {knownReferralTypesToUserFriendlyName[
                    info.getValue() as ReferralType
                  ] ?? "Unknown"}
                </Text>
                {medium !== undefined && (
                  <Text>
                    {knownMediumTypesToUserFriendlyName[medium as MediumType] ??
                      "Unknown"}
                  </Text>
                )}
                {campaign !== undefined && (
                  <Text color={"muted"} fontWeight={"medium"} fontSize={"xs"}>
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
              return (
                <Stack spacing={1} align={"flex-start"}>
                  <Badge variant="subtle" colorScheme="yellow">
                    Lead
                  </Badge>
                  <Text color={"muted"} fontWeight={"medium"} fontSize={"xs"}>
                    {info.row.original.conversion_considered
                      ? `${info.row.original.conversion_considered.times.toLocaleString()} conversion attempt(s)`
                      : "Conversion not attempted"}
                  </Text>
                </Stack>
              );
            }
            return (
              <Badge variant="subtle" colorScheme="green">
                Converted
              </Badge>
            );
          },
        }),
      );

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
    } else {
      columns.push(
        columnHelper.accessor("timestamp", {
          header: () => "",
          cell: (info) => {
            return <Text>Todo</Text>;
          },
        }),
      );
    }

    return columns;
  }, [isDesktop, lastColumnControls, timezone, use24HourTime]);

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
      <Center flex={1}>
        <Stack align={"center"} justify={"center"}>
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
      <Center flex={1}>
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
      boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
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
  const continent = location.continent;
  const region = location.region;

  if (region) {
    return `${city}, ${region}, ${getCountryName(country)}`;
  }

  return `${city}, ${getCountryName(country)}`;
}

function getCountryName(isoCode: string) {
  const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
  return regionNames.of(isoCode);
}

function getFlagForCountry(countryCode: string | undefined) {
  if (countryCode === undefined) {
    return null;
  }
  const code = countryCode.toUpperCase();
  if (hasFlag(code)) {
    const Component = Flags[code as keyof typeof Flags];
    return <Component width={24} />;
  }
  return null;
}

type ReferralType = "direct" | "shreddit" | "google" | "reddit" | "affiliate";
type CampaignType = "self_referral" | "f1";
type MediumType =
  | "cpc"
  | "direct_link"
  | "sidebar"
  | "faqs"
  | "home"
  | "sticky";

const knownReferralTypesToUserFriendlyName: Record<ReferralType, string> = {
  direct: "Organic",
  shreddit: "Shreddit.com",
  google: "Google AdWords",
  reddit: "Reddit.com",
  affiliate: "Affiliate",
};

const knownCampaignTypesToUserFriendlyName: Record<CampaignType, string> = {
  self_referral: "Organic Advertising",
  f1: "Fizzi (1st campaign)",
};

const knownMediumTypesToUserFriendlyName: Record<MediumType, string> = {
  cpc: "Cost-per-Click Ad",
  direct_link: "Direct link",
  faqs: "FAQs page",
  sidebar: "Application sidebar",
  home: "Service homepage",
  sticky: "Stickied post",
};
