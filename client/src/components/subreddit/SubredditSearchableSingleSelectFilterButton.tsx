import React from "react";
import { SearchableSingleSelectFilterButton } from "../filter/button/SearchableSingleSelectFilterButton";
import { autocompleteSubreddits } from "../../api/subreddits";
import { LifecycleStatus } from "../../model/posts";
import { useQuery } from "@tanstack/react-query";
import { ButtonProps } from "@chakra-ui/react";
import { Query } from "../../query";

interface Props {
  label: string;
  lifecycleStatus: LifecycleStatus | undefined;
  selectedSubreddit: string | undefined;
  setSelectedSubreddit: (subreddit: string | undefined) => void;
  size?: ButtonProps["size"];
}

export function SubredditSearchableSingleSelectFilterButton(props: Props) {
  const {
    label,
    lifecycleStatus,
    selectedSubreddit,
    setSelectedSubreddit,
    size,
  } = props;

  const [query, setQuery] = React.useState("");

  // TODO (PD-155): Invalidate on post creation
  const {
    data: autocompleteSubredditFilters,
    isLoading,
    error,
  } = useQuery(
    [Query.QueueSubredditFilters, query, lifecycleStatus],
    async () => {
      const [success, response] = await autocompleteSubreddits(
        query,
        lifecycleStatus,
      );

      if (success) {
        return response.subreddit;
      }
      throw new Error("Failed to fetch subreddits");
    },
    {
      staleTime: 300_000, // 5 minutes
    },
  );

  const getOptions = (query: string) => {
    if (isLoading) {
      return undefined;
    }

    if (error) {
      return "error";
    }

    if (autocompleteSubredditFilters === undefined) {
      return [];
    }
    return autocompleteSubredditFilters.map((subreddit) => ({
      label: subreddit,
      value: subreddit,
    }));
  };

  return (
    <SearchableSingleSelectFilterButton
      getOptions={getOptions}
      onSelect={(option) => setSelectedSubreddit(option?.value)}
      query={query}
      selectedOption={
        selectedSubreddit === undefined
          ? undefined
          : {
              label: selectedSubreddit,
              value: selectedSubreddit,
            }
      }
      setQuery={setQuery}
      size={size ?? "md"}
      unselectedLabel={label}
    />
  );
}
