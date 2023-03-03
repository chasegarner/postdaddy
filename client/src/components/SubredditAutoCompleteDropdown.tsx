import { InputProps, Spinner, Text, useInterval } from "@chakra-ui/react";
import React from "react";
import { getSubredditAutoCompletions, SubredditItem } from "../api/subreddits";
import { AutoCompleteInput } from "./AutoCompleteInput";

interface Props {
  initialValue: string;
  isLoading: boolean;
  onSubmit: (currentValue: string) => void;
  onChange?: (currentValue: string) => void;
  submitOnBlur: boolean;
  size?: InputProps["size"];
  showNsfw: boolean;
}

export function SubredditAutoCompleteInput(props: Props) {
  const [value, setValue] = React.useState(props.initialValue);
  const [suggestions, setSuggestions] = React.useState<
    SubredditItem[] | undefined
  >([]);
  const [waiting, setWaiting] = React.useState(false);
  const [delay, setDelay] = React.useState<number | null>(200);

  async function loadNewSuggestions(query: string) {
    const [success, response] = await getSubredditAutoCompletions(
      query,
      props.showNsfw
    );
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

  React.useEffect(() => {
    if (waiting == false) {
      if (value === undefined || value.trim() !== "") {
        loadNewSuggestions(value);
      }
      setDelay(null);
    }
    setWaiting(false);
  }, [waiting]);

  useInterval(() => {
    setWaiting(true);
  }, delay);

  return (
    <AutoCompleteInput
      leftAddonText={"r/"}
      loadingView={
        <ReloadWaitingComponent callback={loadNewSuggestions} query={value} />
      }
      stringBuilder={(item) => item?.name ?? ""}
      keyGetter={(item) => item.name.toLowerCase()}
      itemBuilder={(item) => <Text>{item.name}</Text>}
      items={suggestions}
      value={value}
      isReadOnly={props.isLoading}
      size={props.size}
      onChange={(e) => {
        setValue(e);
        setDelay(500);
        props.onChange?.(e);
      }}
      onSelect={(item) => {
        props.onSubmit(item.name);
      }}
      onBlur={(value) => {
        if (props.submitOnBlur) {
          props.onSubmit(value);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          props.onSubmit(value);
        }
      }}
    />
  );
}

interface ReloadWaitingProps {
  callback: (query: string) => Promise<void>;
  query: string;
}

function ReloadWaitingComponent(props: ReloadWaitingProps) {
  const [attempt, setAttempt] = React.useState(0);

  const retryDelay = attempt >= 10 ? null : 200 + attempt * 100;

  const interval = useInterval(async () => {
    setAttempt(attempt + 1);
    return await props.callback(props.query);
  }, retryDelay);
  return <Spinner />;
}
