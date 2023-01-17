import {
  Input,
  InputGroup,
  InputLeftElement,
  ListItem,
  Text,
  UnorderedList,
} from "@chakra-ui/react";
import { useCombobox, useMultipleSelection } from "downshift";
import React from "react";
import { FiTag } from "react-icons/fi";
import { Tag } from "../../api/content";

interface Props {
  allTags: Tag[];
  createTag: (name: string) => Promise<boolean>;
}

export function TagSelectionComboBox(props: Props) {
  const [inputValue, setInputValue] = React.useState("");
  const [selectedItems, setSelectedItems] = React.useState<Tag[]>([]);
  // const items = React.useMemo(
  //   () => getFilteredBooks(selectedItems, inputValue),
  //   [selectedItems, inputValue],
  // )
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
    items: props.allTags,
    itemToString(item) {
      return item ? item.name : "";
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
            setSelectedItems([...selectedItems, newSelectedItem]);
          }
          break;

        case useCombobox.stateChangeTypes.InputChange:
          if (newInputValue) {
            setInputValue(newInputValue);
          }

          break;
        default:
          break;
      }
    },
  });

  function makeListItem(item: Tag, index: number) {
    return (
      <ListItem
        width={"inherit"}
        py={2}
        px={3}
        {...getItemProps({
          index,
          item,
        })}
        cursor="pointer"
        backgroundColor={index === highlightedIndex ? "blue.200" : "bg-surface"}
        _first={{
          borderTopRadius: "lg",
        }}
        _last={{
          borderBottomRadius: "lg",
        }}
        key={`${item.id}${index}`}
        {...getItemProps({ item, index })}
      >
        <Text>{item.name}</Text>
        <Text fontSize={"sm"} color="gray.700">
          {item.id}
        </Text>
      </ListItem>
    );
  }

  return (
    <div className="w-[592px]">
      <div className="flex flex-col gap-1">
        <div className="shadow-sm bg-white inline-flex gap-2 items-center flex-wrap p-1.5">
          {selectedItems.map(function renderSelectedItem(
            selectedItemForRender,
            index
          ) {
            return (
              <span
                className="bg-gray-100 rounded-md px-1 focus:bg-red-400"
                key={`selected-item-${index}`}
                {...getSelectedItemProps({
                  selectedItem: selectedItemForRender,
                  index,
                })}
              >
                {selectedItemForRender.name}
                <span
                  className="px-1 cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeSelectedItem(selectedItemForRender);
                  }}
                >
                  &#10005;
                </span>
              </span>
            );
          })}
          <div className="flex gap-0.5 grow">
            <InputGroup>
              <InputLeftElement
                pointerEvents="none"
                children={<FiTag color="gray.300" />}
              />
              <Input
                placeholder="Add a tag"
                {...getInputProps(
                  getDropdownProps({ preventKeyAction: isOpen })
                )}
              />
            </InputGroup>
          </div>
        </div>
      </div>
      <UnorderedList
        mt={2}
        position="absolute"
        borderRadius="lg"
        backgroundColor={"bg-surface"}
        width="100%"
        {...getMenuProps()}
      >
        {isOpen &&
          props.allTags.map((item, index) => makeListItem(item, index))}
        {isOpen && (
          <ListItem
            onClick={async () => {
              await props.createTag(inputValue);
            }}
          >
            Create tag "{inputValue}"
          </ListItem>
        )}
      </UnorderedList>
    </div>
  );
}
