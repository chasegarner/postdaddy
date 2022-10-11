import React from "react";
import Downshift from "downshift";
import { Box, Input, InputProps, List, ListItem } from "@chakra-ui/react";

interface BaseInputProps
  extends Omit<InputProps, "value" | "isReadOnly" | "onChange" | "onKeyDown"> {}

interface Props<T> {
  items: T[] | undefined;
  value: InputProps["value"];
  stringBuilder: (item: T | null) => string;
  itemBuilder: (item: T) => React.ReactElement | null;
  keyGetter: (item: T) => string;
  onChange?: (newValue: string) => void;
  onSelect?: (item: T) => void;
  onKeyDown?: InputProps["onKeyDown"];
  inputProps?: BaseInputProps;
  loadingView: React.ReactElement;
  isReadOnly: InputProps["isReadOnly"];
}

export function AutoCompleteInput<T>(props: Props<T>) {
  return (
    <Downshift
      itemToString={props.stringBuilder}
      onChange={(item: T | null, helpers) => {
        if (item === null) {
          props.onChange?.("");
        } else {
          props.onChange?.(props.stringBuilder(item));
          props.onSelect?.(item);
        }
        helpers.closeMenu();
      }}
    >
      {({
        getInputProps,
        getItemProps,
        getMenuProps,
        isOpen,
        getRootProps,
        openMenu,
      }) => {
        return (
          <Box width={"100%"} {...getRootProps()}>
            <Input
              {...getInputProps()}
              value={props.value}
              onChange={(e) => props.onChange?.(e.target.value)}
              as="input"
              size={"md"}
              onKeyDown={(e) => {
                if (props.isReadOnly) {
                  return;
                }
                openMenu();
                props.onKeyDown?.(e);
              }}
              isReadOnly={props.isReadOnly}
              {...props.inputProps}
            />
            {isOpen && props.items === undefined && props.loadingView}
            {isOpen && props.items !== undefined && (
              <List
                width={"lg"}
                position={"fixed"}
                zIndex={100}
                {...getMenuProps()}
              >
                {props.items.map((item, index) => (
                  <ListItem
                    _hover={{
                      backgroundColor: "blue.200",
                    }}
                    backgroundColor={"bg-surface"}
                    {...getItemProps({
                      key: props.keyGetter(item),
                      index,
                      item,
                    })}
                    cursor="pointer"
                  >
                    {props.itemBuilder(item)}
                  </ListItem>
                ))}
              </List>
            )}
          </Box>
        );
      }}
    </Downshift>
  );
}
