import {
  Button,
  FormControl,
  FormErrorMessage,
  Grid,
  GridItem,
  Input,
  InputGroup,
  InputLeftAddon,
  Spinner,
  Text,
  useBreakpointValue,
  useInterval,
} from "@chakra-ui/react";
import React from "react";
import {
  getSubredditAutoCompletions,
  SubredditItem,
} from "../../../api/subreddits";
import { AutoCompleteInput } from "../../../components/AutoCompleteInput";

interface Props {
  targetName: string;
  initialValue: string;
  onSubmit: (currentValue: string) => void;
  isInvalid: boolean;
  isLoading: boolean;
  errorMessage?: string;
  inputDisplayPrefix?: string;
}

export function TargetSelectionInput(props: Props) {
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
    <FormControl isInvalid={props.isInvalid}>
      <Grid
        templateColumns={useBreakpointValue({ base: "1fr", sm: "4fr 1fr" })}
        gap={"5"}
        mb="3"
      >
        <GridItem>
          <InputGroup>
            {props.inputDisplayPrefix && (
              <InputLeftAddon>{props.inputDisplayPrefix}</InputLeftAddon>
            )}
            <AutoCompleteInput
              loadingView={
                <ReloadWaitingComponent
                  callback={loadNewSuggestions}
                  query={value}
                />
              }
              stringBuilder={(item) => item?.name ?? ""}
              keyGetter={(item) => item.name.toLowerCase()}
              itemBuilder={(item) => (
                <Text py={2} px={3}>
                  {item.name}
                </Text>
              )}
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
          </InputGroup>
        </GridItem>
        <GridItem>
          <Button
            isLoading={props.isLoading}
            loadingText={"Analyzing..."}
            width={"100%"}
            colorScheme="blue"
            onClick={() => props.onSubmit(value)}
          >
            Analyze {props.targetName}
          </Button>
        </GridItem>
      </Grid>
      <FormErrorMessage>
        {props.isInvalid && props.errorMessage}
      </FormErrorMessage>
    </FormControl>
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
