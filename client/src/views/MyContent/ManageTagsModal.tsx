import { Stack, Text } from "@chakra-ui/react";
import React from "react";
import { Tag } from "../../api/content";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import RPTable, { Column } from "../../components/RPTable";

interface OwnManageTagsModalProps {
  tags: Tag[] | undefined;
}

type ManageTagsModalProps = ManagableDialogProps & OwnManageTagsModalProps;

export function ManageTagsModal(props: ManageTagsModalProps) {
  const initialFocusRef = React.useRef<any>();

  const columns: Column<Tag>[] = [
    {
      header: "Name",
      transformer: (tag) => tag.name,
    },
  ];

  return (
    <DialogBox
      title="Edit Tags"
      isOpen={props.isOpen}
      onClose={props.onClose}
      okButtonTitle="Close"
      okButtonAction={props.onClose}
      okButtonProps={{
        isDisabled: false,
      }}
      awaiting={false}
      modalProps={{ size: "3xl", initialFocusRef }}
    >
      <Stack>
        <RPTable columns={columns} keyGetter={(tag) => tag.id} />
      </Stack>
    </DialogBox>
  );
}
