import { Stack, Text } from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import RPTable, { Column } from "../../components/RPTable";

interface OwnManageTagsModalProps {
  tags: string[] | undefined;
}

type ManageTagsModalProps = ManagableDialogProps & OwnManageTagsModalProps;

export function ManageTagsModal(props: ManageTagsModalProps) {
  const initialFocusRef = React.useRef<any>();

  const columns: Column<string>[] = [
    {
      header: "Name",
      transformer: (tag) => tag,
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
      onCloseComplete={props.onCloseComplete}
      modalProps={{ size: "3xl", initialFocusRef }}
    >
      <Stack>
        <RPTable rows={props.tags} columns={columns} keyGetter={(tag) => tag} />
      </Stack>
    </DialogBox>
  );
}
