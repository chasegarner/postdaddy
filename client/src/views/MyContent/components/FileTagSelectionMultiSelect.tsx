import {
  Box,
  Icon,
  Input,
  InputGroup,
  InputLeftElement,
  InputProps,
  ListItem,
  ListItemProps,
  Stack,
  Tag,
  TagCloseButton,
  TagLabel,
  Text,
  UnorderedList,
  useColorModeValue,
} from "@chakra-ui/react";
import { useCombobox, useMultipleSelection } from "downshift";
import React from "react";
import { FiTag } from "react-icons/fi";
import { ContentFile } from "../../../api/content";

interface Props {
  file: ContentFile;
  allTags: string[];
  size?: InputProps["size"];
  onAddTag?: (file: ContentFile, tag: string) => void;
  onDeleteTag?: (file: ContentFile, tag: string) => void;
}

interface TagListItem {
  type: "tag";
  tag: string;
}

interface ActionListItem {
  type: "action";
  action: () => void;
  key: string;
  renderer: () => string;
}

type SelectionItem = TagListItem | ActionListItem;

export function FileTagSelectionMultiSelect(props: Props) {
  const { file, allTags, size, onAddTag, onDeleteTag } = props;

  const [inputValue, setInputValue] = React.useState("");
  const [selectedItems, setSelectedItems] = React.useState<string[]>(file.tags);
  const menuItems = React.useMemo(
    () => generateMenuItems(selectedItems, inputValue),
    [selectedItems, inputValue],
  );

  React.useEffect(() => {
    setSelectedItems(file.tags);
  }, [file]);

  const controlSize = size ?? "md";

  function generateMenuItems(
    selectedTags: string[],
    inputValue: string,
  ): SelectionItem[] {
    const cleanedInputValue = inputValue.trim();

    return cleanedInputValue === ""
      ? generateInitialMenuItems(selectedTags)
      : generateAutoCompleteMenuItems(selectedTags, cleanedInputValue);
  }

  // If the input value.trim() === ""
  function generateInitialMenuItems(selectedTags: string[]) {
    return allTags
      .filter((tag) => !selectedTags.includes(tag))
      .slice(0, 5)
      .map((tag) => {
        return { type: "tag" as any, tag };
      });
  }

  function generateAutoCompleteMenuItems(
    selectedTags: string[],
    inputValue: string,
  ) {
    const actionListItems: ActionListItem[] = [];
    const isInputNew =
      allTags.find((tag) => tag.toLowerCase() === inputValue.toLowerCase()) ===
      undefined;
    if (isInputNew) {
      actionListItems.push({
        type: "action",
        action: async () => {
          setSelectedItems([...selectedItems, inputValue.toLowerCase()]);
          onAddTag?.(file, inputValue.toLowerCase());
        },
        key: "create-tag",
        renderer: () => `Create tag "${inputValue.toLowerCase()}"`,
      });
    }

    const tagItems: TagListItem[] = [];

    allTags.forEach((tag) => {
      // Only add tag items that aren't already selected
      // and that start with the input value
      if (
        !selectedTags.includes(tag) &&
        tag.toLowerCase().startsWith(inputValue.toLowerCase())
      ) {
        tagItems.push({ type: "tag", tag: tag });
      }
    });

    // Sort the tagItems array once after it has been filled
    tagItems.sort((a, b) =>
      a.tag.toLowerCase() < b.tag.toLowerCase() ? -1 : 1,
    );

    return [...tagItems, ...actionListItems];
  }

  const {
    getSelectedItemProps,
    getDropdownProps,
    addSelectedItem,
    removeSelectedItem,
  } = useMultipleSelection({
    selectedItems,
    onStateChange({ selectedItems: newSelectedItems, type }) {
      switch (type) {
        case useMultipleSelection.stateChangeTypes.SelectedItemKeyDownBackspace:
        case useMultipleSelection.stateChangeTypes.SelectedItemKeyDownDelete:
        case useMultipleSelection.stateChangeTypes.DropdownKeyDownBackspace:
        case useMultipleSelection.stateChangeTypes.FunctionRemoveSelectedItem:
          setSelectedItems(newSelectedItems ?? []);
          break;
        default:
          break;
      }
    },
  });
  const {
    isOpen,
    getToggleButtonProps,
    getLabelProps,
    getMenuProps,
    getInputProps,
    highlightedIndex,
    getItemProps,
    selectedItem,
  } = useCombobox({
    items: menuItems,
    itemToString(item) {
      return item ? (item.type === "tag" ? item.tag : item.renderer()) : "";
    },
    inputValue,
    onInputValueChange({ inputValue: newInputValue }) {
      const cleanedInput = (newInputValue ?? "").replace(/\s+/g, "");
      setInputValue(cleanedInput);
    },
    defaultHighlightedIndex: 0,
    selectedItem: null,
    stateReducer(state, actionAndChanges) {
      const { changes, type } = actionAndChanges;
      switch (type) {
        case useCombobox.stateChangeTypes.InputKeyDownEnter:
        case useCombobox.stateChangeTypes.ItemClick:
        case useCombobox.stateChangeTypes.InputBlur:
          return {
            ...changes,
            ...(changes.selectedItem && { isOpen: true, highlightedIndex: 0 }),
          };
        default:
          return changes;
      }
    },
    onStateChange({ type, selectedItem: newSelectedItem }) {
      switch (type) {
        case useCombobox.stateChangeTypes.InputKeyDownEnter:
        case useCombobox.stateChangeTypes.ItemClick:
          if (newSelectedItem) {
            if (newSelectedItem.type === "tag") {
              const newTag = newSelectedItem.tag.toLowerCase();
              setSelectedItems([...selectedItems, newTag]);
              onAddTag?.(file, newTag);
            } else {
              newSelectedItem.action();
            }
          }
          setInputValue(""); // Reset the input value
          break;
        default:
          break;
      }
    },
  });

  const listItemStyles: ListItemProps = {
    width: "inherit",
    py: 2,
    px: 3,
    cursor: "pointer",
    _first: {
      borderTopRadius: "lg",
    },
    _last: {
      borderBottomRadius: "lg",
    },
  };

  function makeListItem(item: SelectionItem, index: number) {
    return (
      <ListItem
        {...listItemStyles}
        backgroundColor={index === highlightedIndex ? "blue.200" : "bg-surface"}
        key={`${item.type === "tag" ? item.tag : item.key}${index}`}
        {...getItemProps({ item, index })}
      >
        <Text>{item.type === "tag" ? item.tag : item.renderer()}</Text>
        <Text fontSize={"sm"} color="gray.700">
          {item.type === "tag" ? item.tag : ""}
        </Text>
      </ListItem>
    );
  }

  return (
    <Stack>
      <InputGroup size={controlSize}>
        <InputLeftElement
          pointerEvents="none"
          children={<Icon as={FiTag} color="gray.300" />}
        />
        <Input
          placeholder="Add a tag"
          autoCapitalize="off"
          autoComplete="off"
          {...getInputProps(getDropdownProps({ preventKeyAction: isOpen }))}
        />
      </InputGroup>
      <Box
        position={"relative"}
        width="100%"
        display={"flex"}
        flexDirection="column"
        flexGrow={1}
        zIndex={"2"}
      >
        <UnorderedList
          mt={2}
          position="absolute"
          borderRadius="lg"
          backgroundColor={"bg-surface"}
          width="100%"
          boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
          maxH={"48"}
          overflowY="scroll"
          {...getMenuProps()}
          margin={0}
        >
          {isOpen && menuItems.map((item, index) => makeListItem(item, index))}
        </UnorderedList>
      </Box>
      <Box display={"inline-block"} zIndex={"1"}>
        {selectedItems.map(
          function renderSelectedItem(selectedItemForRender, index) {
            return (
              <Tag
                size={controlSize}
                borderRadius="full"
                variant="solid"
                colorScheme="blue"
                marginRight={"1"}
                marginBottom={"2"}
                key={`selected-item-${index}`}
                {...getSelectedItemProps({
                  selectedItem: selectedItemForRender,
                  index,
                })}
              >
                <TagLabel>{selectedItemForRender}</TagLabel>
                <TagCloseButton
                  onClick={(e) => {
                    e.stopPropagation();
                    removeSelectedItem(selectedItemForRender);
                    onDeleteTag?.(file, selectedItemForRender);
                  }}
                />
              </Tag>
            );
          },
        )}
      </Box>
    </Stack>
  );
}
