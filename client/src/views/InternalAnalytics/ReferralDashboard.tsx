import { Collapse, Container, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import DateRangePickerButton from "../../components/DateRangePickerButton";
import { ReferralStatsStack } from "./components/ReferralStatsStack";
import {
  useApplicationContext,
  useDatePreferences,
} from "../../context/UserInfoContext";
import { NotFoundView } from "../../components/NotFoundView";
import { ToggleButton } from "../../components/ToggleButton";
import { FaFilter } from "react-icons/fa";
import { ReferralsFilterToolbar } from "./components/ReferralsFilterToolbar";
import {
  UserReferralInfo,
  getReferralsData,
} from "../../api/internal_analytics";
import {
  DateRange,
  getOffsetDateRangeFromToday,
  getSimpleDateFromString,
  makeIsoStringDateRange,
} from "../../utilities/date";
import { ReferralsTableView } from "./components/ReferralsTableView";
import { setAdminPageTitle } from "../../utilities/title";
import { ReferralsActionButton } from "./components/ReferralActionsButton";
import { Continent, ReferralSource, CustomerType } from "./types";
import { useIsDesktop } from "../../hooks/desktop";

export function ReferralDashboard() {
  const { user } = useApplicationContext();

  if (!user.admin) {
    return <NotFoundView />;
  }

  return <_ReferralDashboard />;
}

export function _ReferralDashboard() {
  const isDesktop = useIsDesktop();
  const { timezone } = useDatePreferences();

  const [referralsData, setReferralsData] = React.useState<
    UserReferralInfo[] | undefined | "error"
  >();

  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(false);

  const [dateRange, setDateRange] = React.useState<DateRange>(
    getOffsetDateRangeFromToday(-6, timezone),
  );
  const [source, setSource] = React.useState<ReferralSource | undefined>();
  const [customerType, setCustomerType] = React.useState<
    CustomerType | undefined
  >();
  const [continent, setContinent] = React.useState<Continent | undefined>();
  const [country, setCountry] = React.useState<string | undefined>();

  const knownCountries =
    referralsData !== undefined && referralsData !== "error"
      ? referralsData
          .filter((referral) => referral.sign_up.location !== undefined)
          .map((referral) => referral.sign_up.location!.country)
      : [];

  React.useEffect(() => {
    setAdminPageTitle("Referrals Dashboard");
  }, []);

  React.useEffect(() => {
    loadReferrals();
  }, [continent, country, customerType, dateRange, source]);

  const filtersEnabled =
    source !== undefined ||
    continent !== undefined ||
    country !== undefined ||
    customerType !== undefined;

  const buttonSize = isDesktop ? "md" : "sm";

  async function loadReferrals() {
    setReferralsData(undefined);
    const [success, response] = await getReferralsData({
      range: dateRange,
      source,
      continents: continent ? [continent] : undefined,
      countries: country ? [country] : undefined,
      conversion_considered:
        customerType === "hot_lead"
          ? true
          : customerType === "cold_lead"
          ? false
          : undefined,
      status:
        customerType === "conversion"
          ? "conversion"
          : customerType === undefined
          ? undefined
          : "lead",
    });

    if (success) {
      setReferralsData(response.results);
    } else {
      setReferralsData("error");
    }
  }

  return (
    <Container maxWidth="8xl" p="6">
      <Stack spacing={8}>
        <HStack justify="space-between">
          <DateRangePickerButton
            fromDate={getSimpleDateFromString(dateRange.start)}
            toDate={getSimpleDateFromString(dateRange.end)}
            onRangeChanged={(range) =>
              setDateRange(
                makeIsoStringDateRange(range.from, range.to, timezone),
              )
            }
          />
          <ToggleButton
            aria-label={filterToolbarOpen ? "Hide filters" : "Show filters"}
            icon={<FaFilter />}
            initialState={filterToolbarOpen}
            onOff={() => setFilterToolbarOpen(false)}
            onOn={() => setFilterToolbarOpen(true)}
            size={buttonSize}
          >
            Filters
          </ToggleButton>
        </HStack>
        <Collapse animateOpacity in={filterToolbarOpen}>
          <ReferralsFilterToolbar
            knownCountries={knownCountries}
            source={source}
            setSource={setSource}
            customerType={customerType}
            setCustomerType={setCustomerType}
            country={country}
            setCountry={setCountry}
            buttonSize={buttonSize}
            filtersEnabled={filtersEnabled}
            clearAllFilters={() => {
              setSource(undefined);
              setContinent(undefined);
              setCountry(undefined);
              setCustomerType(undefined);
            }}
            continent={continent}
            setContinent={setContinent}
          />
        </Collapse>
        <Stack spacing={8}>
          <ReferralStatsStack
            referrals={referralsData}
            customerType={customerType}
          />
          <ReferralsTableView
            referrals={referralsData === "error" ? [] : referralsData}
            isLoading={referralsData === undefined}
            hasError={referralsData === "error"}
            lastColumnControls={(referral) => (
              <ReferralsActionButton referral={referral} />
            )}
          />
        </Stack>
      </Stack>
    </Container>
  );
}
