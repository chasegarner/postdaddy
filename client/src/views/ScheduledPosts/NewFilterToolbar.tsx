import { Button, HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { LifecycleStatus, PostRow } from "../../model/posts";
import { useIsDesktop } from "../../hooks/desktop";
import { SingleSelectFilterButton } from "../../components/filter/button/SingleSelectFilterButton";
import { SubredditSearchableSingleSelectFilterButton } from "../../components/subreddit/SubredditSearchableSingleSelectFilterButton";
import { ProxyActionFilterButton } from "../../components/filter/button/ProxyActionFilterButton";
import { useActionModal } from "../../components/ActionDialog";
import { SelectOnlyChooseFileModal } from "../CreateView/components/ChooseFileModal";
import { getContentFile } from "../../api/content";
import DateRangeFilterButton, {
  DateMode,
} from "../../components/filter/button/DateRangeFilterButton";
import {
  DateRange,
  getSimpleDateFromString,
  makeIsoStringDateRange,
} from "../../utilities/date";
import { useDatePreferences } from "../../context/ApplicationStateContext";
import { truncateStringWithEllipsis } from "../../utilities/string";

interface Props {
  rows?: PostRow[];
  accounts: string[];
  selectedAccounts: string[];
  updateSelectedAccounts: (s: string[]) => void;
  selectedSubreddits: string[];
  updateSelectedSubreddits: (s: string[]) => void;
  fileId: string | undefined;
  updateFileId: (fileId: string | undefined) => void;
  dateRange: DateRange | undefined;
  setDateRange: (range: DateRange | undefined) => void;
  dateMode: DateMode;
  lifecycleStatus: LifecycleStatus | undefined;
  buttonSize: "sm" | "md";
  filtersEnabled: boolean;
  clearAllFilters: () => void;
}

export function FilterToolbar(props: Props) {
  const isDesktop = useIsDesktop();
  const { pushModal } = useActionModal();
  const { timezone } = useDatePreferences();

  const [selectedFilename, _setSelectedFilename] = React.useState<
    string | undefined
  >();

  const setSelectedFilename = (filename: string | undefined) => {
    _setSelectedFilename(
      filename === undefined
        ? undefined
        : truncateStringWithEllipsis(filename, 22),
    );
  };

  React.useEffect(() => {
    setInitialFilterFilename();
  }, []);

  const setInitialFilterFilename = async () => {
    if (props.fileId === undefined) {
      return;
    }
    const [success, response] = await getContentFile(props.fileId);

    if (success) {
      setSelectedFilename(response.file.filename);
    } else {
      props.updateFileId(undefined);
    }
  };

  return (
    <HStack
      flex={1}
      justify="space-between"
      mb={isDesktop ? 1 : 3}
      mt={6}
      mx={isDesktop ? 0 : 4}
      spacing={6}
    >
      <Stack
        alignContent="stretch"
        direction={isDesktop ? "row" : "column"}
        flex={1}
        rowGap={isDesktop ? "10px" : undefined}
        spacing={3}
        wrap="wrap"
      >
        {/* TODO: Past a certain number of accounts, this should become a search field */}
        <SingleSelectFilterButton
          onSelect={(option) =>
            props.updateSelectedAccounts(
              option === undefined ? [] : [option.value],
            )
          }
          options={props.accounts.map((account) => ({
            label: account,
            value: account,
          }))}
          selectedOption={
            props.selectedAccounts.length === 0
              ? undefined
              : {
                  label: props.selectedAccounts[0]!,
                  value: props.selectedAccounts[0]!,
                }
          }
          size={props.buttonSize}
          unselectedLabel="Reddit account"
        />
        <SubredditSearchableSingleSelectFilterButton
          label="Subreddit"
          lifecycleStatus={props.lifecycleStatus}
          selectedSubreddit={
            props.selectedSubreddits.length > 0
              ? props.selectedSubreddits[0]!
              : undefined
          }
          setSelectedSubreddit={(subreddit) =>
            subreddit === undefined
              ? props.updateSelectedSubreddits([])
              : props.updateSelectedSubreddits([subreddit])
          }
          size="sm"
        />
        <DateRangeFilterButton
          mode={props.dateMode}
          onRangeChanged={(range) =>
            props.setDateRange(
              range === undefined
                ? undefined
                : makeIsoStringDateRange(range.from, range.to, timezone),
            )
          }
          selectedRange={
            props.dateRange == undefined
              ? undefined
              : {
                  from: getSimpleDateFromString(props.dateRange.start),
                  to: getSimpleDateFromString(props.dateRange.end),
                }
          }
          size="sm"
        />
        <ProxyActionFilterButton
          onClear={() => {
            props.updateFileId(undefined);
            setSelectedFilename(undefined);
          }}
          onClick={() =>
            pushModal(SelectOnlyChooseFileModal, {
              onSelect: (file, _uuid) => {
                props.updateFileId(file.id);
                setSelectedFilename(file.filename);
              },
            })
          }
          selectedOption={
            props.fileId === undefined
              ? undefined
              : {
                  label: selectedFilename ?? "(selected file)",
                  value: props.fileId,
                }
          }
          size={props.buttonSize}
          unselectedLabel="File"
        />
        {props.filtersEnabled && (
          <Button
            onClick={() => props.clearAllFilters()}
            size="sm"
            variant="ghost"
          >
            Clear all
          </Button>
        )}
      </Stack>
    </HStack>
  );
}
