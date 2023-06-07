import { HStack, Stack } from "@chakra-ui/react";
import React from "react";
import { LifecycleStatus, PostRow } from "../../model/posts";
import { useIsDesktop } from "../../hooks/desktop";
import { SearchableSingleSelectFilterButton } from "../../components/filter/button/SearchableSingleSelectFilterButton";
import { SingleSelectFilterButton } from "../../components/filter/button/SingleSelectFilterButton";
import { SubredditSearchableSingleSelectFilterButton } from "../../components/subreddit/SubredditSearchableSingleSelectFilterButton";

interface Props {
  rows?: PostRow[];
  accounts: string[];
  selectedAccounts: string[];
  updateSelectedAccounts: (s: string[]) => void;
  subreddits: string[];
  selectedSubreddits: string[];
  updateSelectedSubreddits: (s: string[]) => void;
  lifecycleStatus: LifecycleStatus | undefined;
}

export function FilterToolbar(props: Props) {
  const isDesktop = useIsDesktop();

  return (
    <HStack
      flex={1}
      mx={isDesktop ? 6 : 4}
      mb={isDesktop ? 6 : 3}
      spacing={6}
      justify="space-between"
    >
      <Stack direction={isDesktop ? "row" : "column"} spacing={3} flex={1}>
        <SingleSelectFilterButton
          size={isDesktop ? "md" : "sm"}
          unselectedLabel="Reddit account"
          selectedOption={
            props.selectedAccounts.length === 0
              ? undefined
              : {
                  label: props.selectedAccounts[0]!,
                  value: props.selectedAccounts[0]!,
                }
          }
          options={props.accounts.map((account) => {
            return { label: account, value: account };
          })}
          onSelect={(option) =>
            props.updateSelectedAccounts(
              option === undefined ? [] : [option.value]
            )
          }
        />
        <SubredditSearchableSingleSelectFilterButton
          label="Subreddit"
          lifecycleStatus={props.lifecycleStatus}
          defaultSubreddits={undefined}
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
        />
      </Stack>
    </HStack>
  );
}
