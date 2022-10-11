import React from "react";
import Downshift from "downshift";
import { Box, Input, List, ListItem } from "@chakra-ui/react";

interface Props<T> {
  items: T[] | undefined;
  initialValue: T | null;
  stringBuilder: (item: T | null) => string;
  itemBuilder: (item: T) => React.ReactElement | null;
  keyGetter: (item: T) => string;
  onSelection: (item: T) => void;
  onClear: () => void;
  filterResults?: (items: T, inputValue: string | null) => T;
}

export function AutoCompleteInput<T>(props: Props<T>) {
  const [value, setValue] = React.useState(props.initialValue);

  return (
    <Downshift
      selectedItem={value}
      itemToString={props.stringBuilder}
      onChange={(item: T | null) => {
        if (item === null) {
          setValue(null);
          props.onClear();
        } else {
          setValue(item);
          props.onSelection(item);
        }
      }}
    >
      {({
        getInputProps,
        getItemProps,
        getMenuProps,
        isOpen,
        inputValue,
        getRootProps,
        openMenu,
      }) => {
        const defaultFilter = () => true;
        return (
          <Box {...getRootProps}>
            <Input
              {...getInputProps()}
              as="input"
              size={"md"}
              onKeyDown={() => openMenu}
            />
            {isOpen && props.items !== undefined && (
              <List {...getMenuProps()}>
                {props.items
                  .filter(
                    (item) =>
                      props.filterResults?.(item, inputValue) ?? defaultFilter
                  )
                  .map((item, index) => (
                    <ListItem
                      {...getItemProps({
                        key: props.keyGetter(item),
                        index,
                        item,
                      })}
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
