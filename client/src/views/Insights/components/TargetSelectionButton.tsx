import {
  Button,
  ButtonProps,
  FormControl,
  FormErrorMessage,
  Grid,
  GridItem,
  useBreakpointValue,
} from "@chakra-ui/react";
import React from "react";

interface Props {
  targetName: string;
  onSubmit: () => void;
  isInvalid: boolean;
  isLoading: boolean;
  errorMessage?: string;
  size?: ButtonProps["size"];
  children: React.ReactElement;
}

export function TargetSelectionButton(props: Props) {
  return (
    <FormControl isInvalid={props.isInvalid}>
      <Grid
        templateColumns={useBreakpointValue(
          { base: "1fr", sm: "4fr 1fr" },
          { ssr: false }
        )}
        gap={"5"}
      >
        <GridItem>{props.children}</GridItem>
        <GridItem>
          <Button
            isLoading={props.isLoading}
            loadingText={"Analyzing..."}
            width={"100%"}
            colorScheme="blue"
            onClick={() => props.onSubmit()}
            size={props.size}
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
