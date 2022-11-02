import { Input, InputGroup, InputLeftAddon } from "@chakra-ui/react";
import React from "react";
import { TargetSelectionButton } from "./TargetSelectionButton";

interface Props {
  initialValue: string;
  isInvalid: boolean;
  isLoading: boolean;
  errorMessage?: string;
  inputDisplayPrefix?: string;
  onSubmit: (currentValue: string) => void;
}

export function CreatorSelectionInput(props: Props) {
  const [value, setValue] = React.useState(props.initialValue);
  return (
    <InputGroup>
      <TargetSelectionButton
        targetName="Creator"
        onSubmit={() => props.onSubmit(value)}
        isInvalid={props.isInvalid}
        isLoading={props.isLoading}
        errorMessage={props.errorMessage}
      >
        <InputGroup>
          <InputLeftAddon>u/</InputLeftAddon>
          <Input
            value={value}
            isReadOnly={props.isLoading}
            onChange={(e) => {
              setValue(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                props.onSubmit(value);
              }
            }}
          ></Input>
        </InputGroup>
      </TargetSelectionButton>
    </InputGroup>
  );
}
