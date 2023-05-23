import {
  Box,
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
  // updateFile: (file: ContentFile) => void;
  allTags: string[];
  popularTags: string[];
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
  const { file, allTags, popularTags, size, onAddTag, onDeleteTag } = props;

  const [inputValue, setInputValue] = React.useState("");
  const [selectedItems, setSelectedItems] = React.useState<string[]>(file.tags);
  const menuItems = React.useMemo(
    () => generateMenuItems(selectedItems, inputValue),
    [selectedItems, inputValue]
  );

  React.useEffect(() => {
    setSelectedItems(file.tags);
    console.log(`Setting tags: ${file.tags}`);
  }, [file]);

  const controlSize = size ?? "md";

  function generateMenuItems(
    selectedTags: string[],
    inputValue: string
  ): SelectionItem[] {
    const cleanedInputValue = inputValue.trim();

    return cleanedInputValue === ""
      ? generateInitialMenuItems(selectedTags)
      : generateAutoCompleteMenuItems(selectedTags, cleanedInputValue);
  }

  // If the input value.trim() === ""
  function generateInitialMenuItems(selectedTags: string[]) {
    return [];
  }

  function generateAutoCompleteMenuItems(
    selectedTags: string[],
    inputValue: string
  ) {
    const actionListItems: ActionListItem[] = [];
    const isInputNew =
      allTags.find((tag) => tag.toLowerCase() === inputValue.toLowerCase()) ===
      undefined;
    if (isInputNew) {
      actionListItems.push({
        type: "action",
        action: async () => {
          setSelectedItems([...selectedItems, inputValue]);
          onAddTag?.(file, inputValue);
        },
        key: "create-tag",
        renderer: () => `Create tag "${inputValue}"`,
      });
    }

    return [
      ...allTags
        .filter((tag) => !selectedTags.includes(tag))
        .filter((item) =>
          item.toLowerCase().startsWith(inputValue.toLowerCase())
        )
        .sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))
        .map((tag) => {
          return { type: "tag" as any, tag };
        }),
      ...actionListItems,
    ];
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
    defaultHighlightedIndex: 0, // after selection, highlight the first item.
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
    onStateChange({
      inputValue: newInputValue,
      type,
      selectedItem: newSelectedItem,
    }) {
      switch (type) {
        case useCombobox.stateChangeTypes.InputKeyDownEnter:
        case useCombobox.stateChangeTypes.ItemClick:
          if (newSelectedItem) {
            if (newSelectedItem.type === "tag") {
              setSelectedItems([...selectedItems, newSelectedItem.tag]);
              onAddTag?.(file, newSelectedItem.tag);
            } else {
              newSelectedItem.action();
            }
          }
          break;

        case useCombobox.stateChangeTypes.InputChange:
          if (newInputValue !== undefined) {
            setInputValue(newInputValue);
          }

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
      <InputGroup>
        <InputLeftElement
          pointerEvents="none"
          children={<FiTag color="gray.300" />}
        />
        <Input
          size={controlSize}
          placeholder="Add a tag"
          {...getInputProps(getDropdownProps({ preventKeyAction: isOpen }))}
        />
      </InputGroup>
      <Box
        position={"relative"}
        width="100%"
        display={"flex"}
        flexDirection="column"
        flexGrow={1}
      >
        <UnorderedList
          mt={2}
          position="absolute"
          borderRadius="lg"
          backgroundColor={"bg-surface"}
          width="100%"
          zIndex={1000}
          boxShadow={{ base: "none", md: useColorModeValue("sm", "sm-dark") }}
          maxH={"48"}
          overflowY="scroll"
          {...getMenuProps()}
          margin={0}
        >
          {isOpen && menuItems.map((item, index) => makeListItem(item, index))}
        </UnorderedList>
      </Box>
      <Box minH={"5vh"}>
        {selectedItems.map(function renderSelectedItem(
          selectedItemForRender,
          index
        ) {
          return (
            <Tag
              size={controlSize}
              borderRadius="full"
              variant="solid"
              colorScheme="green"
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
        })}
      </Box>
    </Stack>
  );
}
