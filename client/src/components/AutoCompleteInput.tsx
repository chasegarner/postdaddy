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
  isReadOnly?: InputProps["isReadOnly"];
  isDisabled?: InputProps["isDisabled"];
  leftAddonText?: string;
  size?: InputProps["size"];
  boxProps?: BoxProps;
  placeholder?: string;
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
      }) => (
        <Box {...props.boxProps} {...getRootProps()} flex={1}>
          <InputGroup size={props.size ?? "md"}>
            {props.leftAddonText !== undefined && (
              <InputLeftAddon>{props.leftAddonText}</InputLeftAddon>
            )}
            <Box
              display="flex"
              flexDirection="column"
              position="relative"
              width="100%"
            >
              <Input
                flexGrow={1}
                {...getInputProps({ onFocus: () => openMenu() })}
                as="input"
                isReadOnly={props.isReadOnly}
                isDisabled={props.isDisabled}
                onBlur={(e) => {
                  props.onBlur?.(e.target.value);
                  closeMenu();
                }}
                onChange={(e) => props.onChange?.(e.target.value)}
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
                size={props.size ?? "md"}
                value={props.value}
                {...props.inputProps}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                spellCheck="false"
                placeholder={props.placeholder}
              />
              {isOpen && props.items !== undefined && (
                <Box flexGrow={1}>
                  <List
                    backgroundColor="bg-surface"
                    borderRadius="lg"
                    boxShadow={{ base: "none", md: shadow }}
                    mt={2}
                    position="absolute"
                    width="100%"
                    {...getMenuProps()}
                  >
                    {props.items.map((item, index) => (
                      <ListItem
                        key={props.keyGetter(item)}
                        px={3}
                        py={2}
                        width="inherit"
                        {...getItemProps({
                          index,
                          item,
                        })}
                        _first={{
                          borderTopRadius: "lg",
                        }}
                        _last={{
                          borderBottomRadius: "lg",
                        }}
                        backgroundColor={
                          index === highlightedIndex ? "blue.200" : "bg-surface"
                        }
                        cursor="pointer"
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
                    backgroundColor="bg-surface"
                    borderRadius="lg"
                    mt={2}
                    position="absolute"
                    px={3}
                    py={2}
                    width="100%"
                  >
                    {props.loadingView}
                  </Box>
                </Box>
              )}
            </Box>
          </InputGroup>
        </Box>
      )}
    </Downshift>
  );
}
