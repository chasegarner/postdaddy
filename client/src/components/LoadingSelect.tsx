import React from "react";
import { Select, SelectProps, Skeleton } from "@chakra-ui/react";

export interface LoadingSelectProps<T> {
  values: T[] | undefined;
  renderer: (item: T) => JSX.IntrinsicElements["option"];
  onChangeCallback: (value: string) => void;
  value: string | undefined;
  selectProps?: SelectProps;
}

export const LoadingSelect = <T,>(props: LoadingSelectProps<T>) => {
  return (
    <Skeleton isLoaded={props.values !== undefined}>
      <Select
        {...props.selectProps}
        value={props.value}
        onChange={(event) => props.onChangeCallback(event.target.value)}
      >
        {props.values !== undefined &&
          props.values.map((choice: T) => {
            return props.renderer(choice);
          })}
      </Select>
    </Skeleton>
  );
};
