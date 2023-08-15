import { Stack } from "@chakra-ui/react";
import React from "react";
import { ManagableDialogProps } from "../../components/ActionDialog";
import DialogBox from "../../components/DialogBox";
import RpTable, { Column } from "../../components/BaseTable";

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
      awaiting={false}
      isOpen={props.isOpen}
      modalProps={{ size: "3xl", initialFocusRef }}
      okButtonAction={props.onClose}
      okButtonProps={{
        isDisabled: false,
      }}
      okButtonTitle="Close"
      onClose={props.onClose}
      onCloseComplete={props.onCloseComplete}
      title="Edit Tags"
    >
      <Stack>
        <RpTable columns={columns} keyGetter={(tag) => tag} rows={props.tags} />
      </Stack>
    </DialogBox>
  );
}
