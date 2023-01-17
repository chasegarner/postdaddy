import {
  Box,
  Input,
  InputGroup,
  InputLeftElement,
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
import { ContentTag } from "../../api/content";

interface Props {
  allTags: ContentTag[];
  createTag: (name: string) => Promise<boolean>;
}

interface TagListItem {
  type: "tag";
  tag: ContentTag;
}

interface ActionListItem {
  type: "action";
  action: () => void;
  key: string;
  renderer: () => string;
}

type SelectionItem = TagListItem | ActionListItem;

export function TagSelectionComboBox(props: Props) {
  const [inputValue, setInputValue] = React.useState("");
  const [selectedItems, setSelectedItems] = React.useState<ContentTag[]>([]);
  const items = React.useMemo(
    () => generateItems(selectedItems, inputValue),
    [selectedItems, inputValue]
  );

  function generateItems(
    selectedTags: ContentTag[],
    inputValue: string
  ): SelectionItem[] {
    console.log("Rendering");
    const cleanedInputValue = inputValue.trim();
    const availableActions: ActionListItem[] = [];
    const isInputNew =
      props.allTags.find(
        (tag) => tag.name.toLowerCase() === cleanedInputValue.toLowerCase()
      ) === undefined;
    if (cleanedInputValue !== "" && isInputNew) {
      availableActions.push({
        type: "action",
        action: async () => await props.createTag(cleanedInputValue),
        key: "create-tag",
        renderer: () => `Create tag "${cleanedInputValue}"`,
      });
    }

    return [
      ...props.allTags
        .filter((tag) => !selectedTags.includes(tag))
        .filter(
          (item) =>
            cleanedInputValue === "" ||
            item.name.toLowerCase().startsWith(cleanedInputValue.toLowerCase())
        )
        .sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1))
        .map((tag) => {
          return { type: "tag" as any, tag };
        }),
      ...availableActions,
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
    items: items,
    itemToString(item) {
      return item
        ? item.type === "tag"
          ? item.tag.name
          : item.renderer()
        : "";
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
        key={`${item.type === "tag" ? item.tag.id : item.key}${index}`}
        {...getItemProps({ item, index })}
      >
        <Text>{item.type === "tag" ? item.tag.name : item.renderer()}</Text>
        <Text fontSize={"sm"} color="gray.700">
          {item.type === "tag" ? item.tag.id : ""}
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
          {isOpen && items.map((item, index) => makeListItem(item, index))}
        </UnorderedList>
      </Box>
      <Box minH={"5vh"}>
        {selectedItems.map(function renderSelectedItem(
          selectedItemForRender,
          index
        ) {
          return (
            <Tag
              size={"lg"}
              borderRadius="full"
              variant="solid"
              colorScheme="green"
              key={`selected-item-${index}`}
              {...getSelectedItemProps({
                selectedItem: selectedItemForRender,
                index,
              })}
            >
              <TagLabel>{selectedItemForRender.name}</TagLabel>
              <TagCloseButton
                onClick={(e) => {
                  e.stopPropagation();
                  removeSelectedItem(selectedItemForRender);
                }}
              />
            </Tag>
          );
        })}
      </Box>
    </Stack>
  );
}
