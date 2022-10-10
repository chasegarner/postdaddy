import {
  Button,
  FormControl,
  FormErrorMessage,
  Grid,
  GridItem,
  Input,
  InputGroup,
  InputLeftAddon,
  useBreakpointValue,
} from "@chakra-ui/react";
import React from "react";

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
            <Input
              isReadOnly={props.isLoading}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  props.onSubmit(value);
                }
              }}
            ></Input>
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
