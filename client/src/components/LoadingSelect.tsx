import React from "react";
import { Select, SelectProps, Skeleton } from "@chakra-ui/react";

interface ActionItem {
  value: string;
  onChange?: (value: string) => void;
}

export interface LoadingSelectProps<T> {
  values: T[] | undefined;
  renderer: (item: T) => JSX.IntrinsicElements["option"];
  onChangeCallback: (value: string) => void;
  value: string | undefined;
  additionalValues?: ActionItem[];
  selectProps?: Omit<SelectProps, "value" | "onChange">;
}

export function LoadingSelect<T>(props: LoadingSelectProps<T>) {
  return (
    <Skeleton isLoaded={props.values !== undefined}>
      <Select
        {...props.selectProps}
        onChange={(event) => {
          const value: string = event.target.value;
          if (props.additionalValues) {
            const match = props.additionalValues.find(
              (item) => item.value === value,
            );
            if (match && match.onChange) {
              return match.onChange(match.value);
            }
          }
          return props.onChangeCallback(value);
        }}
        value={props.value}
      >
        <>
          {props.values !== undefined &&
            props.values.map((choice: T) => props.renderer(choice))}
          {props.additionalValues !== undefined && (
            <option disabled value="">
              ─────────────────────────
            </option>
          )}
          {props.additionalValues !== undefined &&
            props.additionalValues.map((item: ActionItem) => (
              <option key={item.value}>{item.value}</option>
            ))}
        </>
      </Select>
    </Skeleton>
  );
}
