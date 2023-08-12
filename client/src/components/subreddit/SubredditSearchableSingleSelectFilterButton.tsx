import React from "react";
import { SearchableSingleSelectFilterButton } from "../filter/button/SearchableSingleSelectFilterButton";
import { autocompleteSubreddits } from "../../api/subreddits";
import { LifecycleStatus } from "../../model/posts";
import { useIsDesktop } from "../../hooks/desktop";
import { useQuery } from "@tanstack/react-query";
import { ButtonProps } from "@chakra-ui/react";

interface Props {
  label: string;
  lifecycleStatus: LifecycleStatus | undefined;
  selectedSubreddit: string | undefined;
  setSelectedSubreddit: (subreddit: string | undefined) => void;
  size?: ButtonProps["size"];
}

export function SubredditSearchableSingleSelectFilterButton(props: Props) {
  const { label, lifecycleStatus, selectedSubreddit, setSelectedSubreddit } =
    props;
  const isDesktop = useIsDesktop();

  const [query, setQuery] = React.useState("");

  // TODO: Invalidate on post creation
  const {
    data: autocompleteSubredditFilters,
    isLoading,
    error,
  } = useQuery(
    ["autocompletePostSubreddits", query, lifecycleStatus],
    async () => {
      const [success, response] = await autocompleteSubreddits(
        query,
        lifecycleStatus,
      );

      if (success) {
        return response.subreddit;
      } else {
        throw new Error("Failed to fetch subreddits");
      }
    },
    {
      staleTime: 300_000, // 5 minutes
    },
  );

  const getOptions = (query: string) => {
    setQuery(query.toLowerCase().trim());

    if (isLoading) {
      return undefined;
    }

    if (error) {
      return "error";
    }

    if (autocompleteSubredditFilters === undefined) {
      return [];
    }
    return autocompleteSubredditFilters.map((subreddit) => {
      return { label: subreddit, value: subreddit };
    });
  };

  return (
    <SearchableSingleSelectFilterButton
      size={props.size ?? "md"}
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
