import React from "react";
import { HStack, IconButton } from "@chakra-ui/react";
import { FiEdit, FiTrash2 } from "react-icons/fi";
import { PostRow } from "../../model/posts";

export function generateEndButtons(
  onEditClick: (row: PostRow) => void,
  onDeleteClick: (row: PostRow, index: number) => void,
  data: PostRow,
  index: number,
) {
  if (data.lifecycle === "completed") {
    return null;
  }
  return (
    <HStack spacing="1">
      {onEditClick && (
        <IconButton
          icon={<FiEdit fontSize="1.25rem" />}
          variant="ghost"
          aria-label="Edit post"
          onClick={() => {
            onEditClick(data);
          }}
        />
      )}
      {onDeleteClick && (
        <IconButton
          icon={<FiTrash2 fontSize="1.25rem" />}
          variant="ghost"
          aria-label="Delete post"
          onClick={() => {
            onDeleteClick(data, index);
          }}
        />
      )}
    </HStack>
  );
}
