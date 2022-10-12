import { Spinner, Text, useInterval } from "@chakra-ui/react";
import React from "react";
import {
  getSubredditAutoCompletions,
  SubredditItem,
} from "../../../api/subreddits";
import { AutoCompleteInput } from "../../../components/AutoCompleteInput";
import { TargetSelectionInput } from "./TargetSelectionInput";

interface Props {
  initialValue: string;
  isInvalid: boolean;
  isLoading: boolean;
  errorMessage?: string;
  inputDisplayPrefix?: string;
  onSubmit: (currentValue: string) => void;
}

export function SubredditSelectionInput(props: Props) {
  const [value, setValue] = React.useState(props.initialValue);
  const [suggestions, setSuggestions] = React.useState<
    SubredditItem[] | undefined
  >([]);

  async function loadNewSuggestions(query: string) {
    const [success, response] = await getSubredditAutoCompletions(query);
    if (success) {
      if (response.status === "ready") {
        setSuggestions(response.autocomplete);
      } else if (response.status === "pending") {
        setSuggestions(undefined);
      } else if (response.status === "unavailable") {
        setSuggestions([]);
      }
    }
  }

  return (
    <TargetSelectionInput
      targetName="Subreddit"
      onSubmit={() => props.onSubmit(value)}
      isInvalid={props.isInvalid}
      isLoading={props.isLoading}
      errorMessage={props.errorMessage}
    >
      <AutoCompleteInput
        leftAddonText={props.inputDisplayPrefix}
        loadingView={
          <ReloadWaitingComponent callback={loadNewSuggestions} query={value} />
        }
        stringBuilder={(item) => item?.name ?? ""}
        keyGetter={(item) => item.name.toLowerCase()}
        itemBuilder={(item) => <Text>{item.name}</Text>}
        items={suggestions}
        value={value}
        isReadOnly={props.isLoading}
        onChange={(e) => {
          setValue(e);
          loadNewSuggestions(e);
        }}
        onSelect={(item) => {
          props.onSubmit(item.name);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            props.onSubmit(value);
          }
        }}
      ></AutoCompleteInput>
    </TargetSelectionInput>
  );
}

interface ReloadWaitingProps {
  callback: (query: string) => Promise<void>;
  query: string;
}

function ReloadWaitingComponent(props: ReloadWaitingProps) {
  const interval = useInterval(
    async () => await props.callback(props.query),
    50
  );
  return <Spinner />;
}
