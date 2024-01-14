import {
  BoxProps,
  InputProps,
  Spinner,
  Text,
  useInterval,
} from "@chakra-ui/react";
import React from "react";
import { getSubredditAutoCompletions } from "../api/subreddits";
import { AutoCompleteInput } from "./AutoCompleteInput";
import { useQuery } from "@tanstack/react-query";
import { Query } from "../query";
import { useDebounce } from "../hooks/debounce";

interface Props {
  value: string;
  isLoading?: boolean;
  isDisabled?: boolean;
  onSubmit: (currentValue: string) => void;
  onChange: (currentValue: string) => void;
  onKeyDown?: (keyName: string) => void;
  submitOnBlur: boolean;
  size?: InputProps["size"];
  showNsfw: boolean;
  boxProps?: BoxProps;
  placeholder?: string;
}

export function SubredditAutoCompleteInput(props: Props) {
  const query = props.value.trim().toLowerCase();
  const debouncedQuery = useDebounce(query, 500);

  const {
    data: suggestions,
    isLoading,
    error,
    refetch,
  } = useQuery(
    [Query.SubredditAutocomplete, debouncedQuery],
    async () => {
      if (debouncedQuery === "") {
        return [];
      }

      const [success, response] = await getSubredditAutoCompletions(
        props.value,
        props.showNsfw,
      );

      if (success) {
        if (response.status === "ready") {
          return response.autocomplete;
        } else if (response.status === "pending") {
          return undefined;
        }
      }

      return [];
    },
    {
      staleTime: 86_400_000, // One day
    },
  );

  return (
    <AutoCompleteInput
      boxProps={props.boxProps}
      isReadOnly={props.isLoading}
      isDisabled={props.isDisabled}
      itemBuilder={(item) => <Text>{item.name}</Text>}
      items={suggestions}
      keyGetter={(item) => item.name.toLowerCase()}
      leftAddonText="r/"
      loadingView={<ReloadWaitingComponent callback={refetch} />}
      onBlur={(value) => {
        if (props.submitOnBlur) {
          props.onSubmit(value);
        }
      }}
      onChange={(e) => {
        props.onChange?.(e);
      }}
      onSelect={(item) => {
        props.onSubmit(item.name);
      }}
      onKeyDown={(e) => {
        props.onKeyDown?.(e.key);
      }}
      size={props.size}
      stringBuilder={(item) => item?.name ?? ""}
      value={props.value}
      placeholder={props.placeholder}
    />
  );
}

interface ReloadWaitingProps {
  callback: () => Promise<any>;
}

function ReloadWaitingComponent(props: ReloadWaitingProps) {
  const [attempt, setAttempt] = React.useState(0);

  const retryDelay = attempt >= 10 ? null : 200 + attempt * 500;

  const interval = useInterval(async () => {
    setAttempt(attempt + 1);
    return await props.callback();
  }, retryDelay);
  return <Spinner />;
}
