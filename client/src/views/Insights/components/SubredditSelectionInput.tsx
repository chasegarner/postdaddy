import { ResponsiveValue } from "@chakra-ui/react";
import React from "react";
import { SubredditAutoCompleteInput } from "../../../components/SubredditAutoCompleteDropdown";
import { TargetSelectionButton } from "./TargetSelectionButton";

interface Props {
  initialValue: string;
  isInvalid?: boolean;
  isLoading: boolean;
  errorMessage?: string;
  inputDisplayPrefix?: string;
  onSubmit: (currentValue: string) => void;
  showNsfw: boolean;
  size?: ResponsiveValue<"md" | "lg">;
}

export function SubredditSelectionInput(props: Props) {
  const [value, setValue] = React.useState(props.initialValue);

  return (
    <TargetSelectionButton
      targetName="Subreddit"
      onSubmit={() => props.onSubmit(value)}
      isInvalid={props.isInvalid ?? false}
      isLoading={props.isLoading}
      errorMessage={props.errorMessage}
      size={props.size}
    >
      <SubredditAutoCompleteInput
        initialValue={props.initialValue}
        isLoading={props.isLoading}
        onSubmit={(selectedValue) => {
          setValue(selectedValue);
          props.onSubmit(selectedValue);
        }}
        onChange={(currentValue) => {
          setValue(currentValue);
        }}
        submitOnBlur={false}
        showNsfw={props.showNsfw}
        size={props.size}
      />
    </TargetSelectionButton>
  );
}
