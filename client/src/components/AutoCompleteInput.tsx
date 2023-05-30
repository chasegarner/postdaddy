import React from "react";
import Downshift from "downshift";
import {
  Box,
  BoxProps,
  Input,
  InputGroup,
  InputLeftAddon,
  InputProps,
  List,
  ListItem,
  useColorModeValue,
} from "@chakra-ui/react";

interface BaseInputProps
  extends Omit<InputProps, "value" | "isReadOnly" | "onChange" | "onKeyDown"> {}

interface Props<T> {
  items: T[] | undefined;
  value: InputProps["value"];
  stringBuilder: (item: T | null) => string;
  itemBuilder: (item: T) => React.ReactElement | null;
  keyGetter: (item: T) => string;
  onChange?: (newValue: string) => void;
  onBlur?: (newValue: string) => void;
  onSelect?: (item: T) => void;
  onKeyDown?: InputProps["onKeyDown"];
  inputProps?: BaseInputProps;
  loadingView: React.ReactElement;
  isReadOnly: InputProps["isReadOnly"];
  leftAddonText?: string;
  size?: InputProps["size"];
  boxProps?: BoxProps;
}

export function AutoCompleteInput<T>(props: Props<T>) {
  const shadow = useColorModeValue("sm", "sm-dark");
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
        closeMenu,
        highlightedIndex,
        clearSelection,
      }) => {
        return (
          <Box {...props.boxProps} {...getRootProps()} flex={1}>
            <InputGroup size={props.size ?? "md"}>
              {props.leftAddonText !== undefined && (
                <InputLeftAddon>{props.leftAddonText}</InputLeftAddon>
              )}
              <Box
                position={"relative"}
                width="100%"
                display={"flex"}
                flexDirection="column"
              >
                <Input
                  autoCorrect="false"
                  spellCheck="false"
                  autoCapitalize="false"
                  autoComplete="false"
                  flexGrow={1}
                  {...getInputProps({ onFocus: openMenu })}
                  value={props.value}
                  onChange={(e) => props.onChange?.(e.target.value)}
                  onBlur={(e) => {
                    props.onBlur?.(e.target.value);
                    closeMenu();
                  }}
                  as="input"
                  size={props.size ?? "md"}
                  onKeyDown={(e) => {
                    if (props.isReadOnly) {
                      return;
                    }
                    if (e.key === "Enter") {
                      closeMenu();
                    } else if (e.key.length === 1) {
                      clearSelection();
                      openMenu();
                    }
                    props.onKeyDown?.(e);
                    getInputProps().onKeyDown?.(e);
                  }}
                  isReadOnly={props.isReadOnly}
                  {...props.inputProps}
                />
                {isOpen && props.items !== undefined && (
                  <Box flexGrow={1}>
                    <List
                      mt={2}
                      position="absolute"
                      borderRadius="lg"
                      backgroundColor={"bg-surface"}
                      width="100%"
                      boxShadow={{ base: "none", md: shadow }}
                      {...getMenuProps()}
                    >
                      {props.items.map((item, index) => (
                        <ListItem
                          width={"inherit"}
                          py={2}
                          px={3}
                          {...getItemProps({
                            key: props.keyGetter(item),
                            index,
                            item,
                          })}
                          cursor="pointer"
                          backgroundColor={
                            index === highlightedIndex
                              ? "blue.200"
                              : "bg-surface"
                          }
                          _first={{
                            borderTopRadius: "lg",
                          }}
                          _last={{
                            borderBottomRadius: "lg",
                          }}
                        >
                          {props.itemBuilder(item)}
                        </ListItem>
                      ))}
                    </List>
                  </Box>
                )}
                {isOpen && props.items === undefined && (
                  <Box flexGrow={1}>
                    <Box
                      py={2}
                      px={3}
                      mt={2}
                      position="absolute"
                      borderRadius="lg"
                      backgroundColor={"bg-surface"}
                      width="100%"
                    >
                      {props.loadingView}
                    </Box>
                  </Box>
                )}
              </Box>
            </InputGroup>
          </Box>
        );
      }}
    </Downshift>
  );
}
