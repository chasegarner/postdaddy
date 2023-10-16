import {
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
import { TanChakraTable } from "../../../components/TanChakraTable";
import { makeShortFormatDate } from "../../../utilities/date";
import { hasFlag } from "country-flag-icons";
import * as Flags from "country-flag-icons/react/3x2";
import { UAParser } from "ua-parser-js";
import { UserAgentDataRow } from "./UserAgentDataRow";

interface Props {
  referrals: UserReferralInfo[] | undefined;
  hasError: boolean;
  isLoading: boolean;
  lastColumnControls?: (
    file: UserReferralInfo,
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
          header: () => "Date",
          cell: (info) => {
            makeShortFormatDate(info.getValue(), timezone, use24HourTime);
          },
        }),
        columnHelper.accessor("email_address", {
          header: () => "Email Address",
          cell: (info) => info.getValue(),
        }),
        columnHelper.accessor("sign_up.ip", {
          header: () => "Location",
          cell: (info) => {
            return (
              <HStack>
                {getFlagForCountry(info.row.original.sign_up.location?.country)}
                <Stack>
                  {info.row.original.sign_up.location && (
                    <Text>
                      {formatLocation(info.row.original.sign_up.location)}
                    </Text>
                  )}
                  <Text>{info.getValue()}</Text>
                </Stack>
              </HStack>
            );
          },
        }),
        columnHelper.accessor("sign_up.user_agent", {
          header: () => "Device Info",
          cell: (info) => {
            const parser = userAgentParser.setUA(info.getValue());
            const userAgentInfo = parser.getResult();
            return <UserAgentDataRow data={userAgentInfo} />;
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
    <Flex direction="column" flex={1} height="100%" overflowY="scroll">
      <Flex direction="column" overflowX="auto">
        {referrals?.length !== 0 && (
          <TanChakraTable stickyHeaders table={table} />
        )}
      </Flex>
    </Flex>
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
    return `${city}, ${region}, ${country} (${continent})`;
  }

  return `${city}, ${country} (${continent})`;
}

function getFlagForCountry(countryCode: string | undefined) {
  if (countryCode === undefined) {
    return null;
  }
  const code = countryCode.toUpperCase();
  if (hasFlag(code)) {
    const Component = Flags[code as keyof typeof Flags];
    return <Component />;
  }
  return null;
}
