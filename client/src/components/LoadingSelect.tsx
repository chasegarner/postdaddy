import React from "react";
import { Select, SelectProps, Skeleton } from "@chakra-ui/react";

export interface LoadingSelectProps<T> extends Omit<SelectProps, "onChange"> {
  values: T[] | undefined;
  renderer: (item: T) => JSX.IntrinsicElements["option"];
  onChangeCallback: (value: string) => void;
}

export const LoadingSelect = <T,>(props: LoadingSelectProps<T>) => {
  return (
    <Skeleton isLoaded={props.values !== undefined}>
      <Select
        {...props}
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
