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

export function ReferralDashboard() {
  const { user } = useApplicationContext();

  if (!user.admin) {
    return <NotFoundView />;
  }

  return <_ReferralDashboard />;
}

export function _ReferralDashboard() {
  const { timezone } = useDatePreferences();

  const [referralsData, setReferralsData] = React.useState<
    UserReferralInfo[] | undefined | "error"
  >();

  const [filterToolbarOpen, setFilterToolbarOpen] = React.useState(false);

  const [dateRange, setDateRange] = React.useState<DateRange>(
    getOffsetDateRangeFromToday(-6, timezone),
  );

  const filtersEnabled = true;

  async function loadReferrals() {
    const [success, response] = await getReferralsData({
      range: dateRange,
    });

    if (success) {
      setReferralsData(response.results);
    } else {
      setReferralsData("error");
    }
  }

  React.useEffect(() => {
    setAdminPageTitle("Referrals Dashboard");
  }, []);

  React.useEffect(() => {
    loadReferrals();
  }, []);

  return (
    <Container maxWidth="8xl" p="6">
      <Stack spacing={8}>
        <HStack justify={"space-between"}>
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
            size="md"
          >
            Filters
          </ToggleButton>
        </HStack>
        <Collapse animateOpacity in={filterToolbarOpen}>
          <ReferralsFilterToolbar
            buttonSize="sm"
            filtersEnabled={filtersEnabled}
            clearAllFilters={() => {}}
          />
        </Collapse>
        <Stack spacing={12}>
          <ReferralStatsStack />
          <ReferralsTableView
            referrals={referralsData !== "error" ? referralsData : []}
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
