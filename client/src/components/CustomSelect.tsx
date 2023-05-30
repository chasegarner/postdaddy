import React from "react";
import { useSelect } from "downshift";
import {
  Box,
  BoxProps,
  List,
  ListItem,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import { ChevronDownIcon } from "@chakra-ui/icons";

interface Props<T> {
  items: T[];
  placeholder: T;
  value: T;
  stringBuilder: (item: T | null) => string;
  itemBuilder: (item: T, selected: boolean) => React.ReactElement | null;
  keyGetter: (item: T) => string;
  onChange?: (newItem: T | undefined) => void;
  isDisabled?: boolean;
  isInvalid?: boolean;
}

export function CustomSelect<T>(props: Props<T>) {
  const allItems = [props.placeholder].concat(props.items);

  const {
    isOpen,
    highlightedIndex,
    getToggleButtonProps,
    getMenuProps,
    getItemProps,
  } = useSelect({
    items: allItems,
    itemToString: props.stringBuilder,
    selectedItem: props.value,
    onSelectedItemChange: (state) =>
      props.onChange?.(state.selectedItem ?? undefined),
  });

  const selectionBoxContentProps: BoxProps = {
    backgroundColor: "bg-surface",
    borderRadius: "md",
    borderWidth: "1px",
    borderColor: "chakra-border-color",
    fontSize: "md",
    height: "10",
    lineHeight: "9",
    paddingInlineEnd: "8",
    paddingInlineStart: "4",
    paddingBottom: "1px",
    position: "relative",
    width: "100%",
    minWidth: "0px",
    outline: "2px solid transparent",
    outlineOffset: "2px",
    transitionProperty: "common",
    transitionDuration: "normal",
    userSelect: "none",
    _hover: {
      borderColor: "gray.300",
      cursor: "default",
    },
    _focus: {
      borderColor: "brand.500",
      boxShadow: "0px 0px 0px 1px rgb(49, 130, 206)",
    },
    _invalid: {
      borderColor: "red",
      boxShadow: "0 0 0 1px #E53",
    },
  };

  const downArrowProps: BoxProps = {
    alignItems: "center",
    display: "inline-flex",
    fontSize: "xl",
    height: "100%",
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
    right: "2",
    top: "50%",
    transform: "translateY(-50%)",
    width: "6",
  };

  const selectRef: React.Ref<any> = React.useRef();

  let additionalSelectionBoxProps: BoxProps;
  let additionalDownArrowProps: BoxProps;

  if (props.isDisabled) {
    additionalSelectionBoxProps = {
      opacity: 0.4,
      cursor: "not-allowed",
    };
    additionalDownArrowProps = { opacity: 0.5 };
  } else {
    additionalSelectionBoxProps = { tabIndex: 0 };
    additionalDownArrowProps = {};
  }

  return (
    <Box>
      <Box
        aria-disabled={props.isDisabled}
        aria-invalid={props.isInvalid}
        position={"relative"}
        borderColor={"chakra-border-color"}
        // border="1px"
        // borderRadius={"md"}
        width={"100%"}
        height="fit-content"
        {...getToggleButtonProps({
          disabled: props.isDisabled,
          onClick: () => {
            if (props.isDisabled !== true) {
              selectRef.current.focus();
            }
          },
        })}
      >
        <Box
          ref={selectRef}
          aria-invalid={props.isInvalid}
          {...selectionBoxContentProps}
          {...additionalSelectionBoxProps}
        >
          {props.itemBuilder(props.value, false)}
        </Box>
        <Box {...downArrowProps} {...additionalDownArrowProps}>
          <ChevronDownIcon />
        </Box>
      </Box>
      <Box flexGrow={1}>
        <List
          {...getMenuProps()}
          mt={2}
          position="absolute"
          borderRadius="lg"
          backgroundColor={"bg-surface"}
          width="100%"
          zIndex={1000}
          boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
          maxH={"48"}
          overflowY="scroll"
        >
          {isOpen &&
            allItems.map((item, index) => (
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
                  index === highlightedIndex ? "blue.200" : "bg-surface"
                }
                _first={{
                  borderTopRadius: "lg",
                }}
                _last={{
                  borderBottomRadius: "lg",
                }}
              >
                {props.itemBuilder(item, item === props.value)}
              </ListItem>
            ))}
        </List>
      </Box>
    </Box>
  );
}
