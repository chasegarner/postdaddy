import React from "react";
import { SearchableSingleSelectFilterButton } from "../filter/button/SearchableSingleSelectFilterButton";
import { autocompleteSubreddits } from "../../api/subreddits";
import { LifecycleStatus } from "../../model/posts";
import { useIsDesktop } from "../../hooks/desktop";

interface Props {
  label: string;
  lifecycleStatus: LifecycleStatus | undefined;
  defaultSubreddits: string[] | undefined;
  selectedSubreddit: string | undefined;
  setSelectedSubreddit: (subreddit: string | undefined) => void;
}

export function SubredditSearchableSingleSelectFilterButton(props: Props) {
  const {
    label,
    lifecycleStatus,
    defaultSubreddits,
    selectedSubreddit,
    setSelectedSubreddit,
  } = props;
  const isDesktop = useIsDesktop();

  async function loadSubredditAutocompletions(query: string) {
    const [success, response] = await autocompleteSubreddits(
      query,
      lifecycleStatus
    );

    if (success) {
      return response.subreddit;
    } else {
      return [];
    }
  }

  const getOptions = React.useCallback(
    async (query: string) => {
      if (query.trim() === "" && defaultSubreddits !== undefined) {
        return defaultSubreddits.slice(0, 5).map((subreddit) => {
          return { label: subreddit, value: subreddit };
        });
      }
      const resolvedQuery = query.toLowerCase().trim();
      const autocompleteSubredditFilters = await loadSubredditAutocompletions(
        resolvedQuery
      );
      return autocompleteSubredditFilters.map((subreddit) => {
        return { label: subreddit, value: subreddit };
      });
    },
    [defaultSubreddits]
  );

  return (
    <SearchableSingleSelectFilterButton
      size={isDesktop ? "md" : "sm"}
      unselectedLabel={label}
      selectedOption={
        selectedSubreddit === undefined
          ? undefined
          : {
              label: selectedSubreddit,
              value: selectedSubreddit,
            }
      }
      onSelect={(option) => setSelectedSubreddit(option?.value)}
      getOptions={getOptions}
    />
  );
}
