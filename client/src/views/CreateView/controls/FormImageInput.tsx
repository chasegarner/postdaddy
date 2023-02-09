import { Button, FormControl, FormLabel } from "@chakra-ui/react";
import React from "react";
import { useActionModal } from "../../../components/ActionDialog";
import { ChooseFileModal } from "../components/ChooseFileModal";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
}

export function FormImageInput(props: Props) {
  const { pushModal } = useActionModal();
  return (
    <FormControl>
      <FormLabel htmlFor="link">Media Upload</FormLabel>
      {props.formik.values.fileId !== "" && (
        <Button onClick={() => props.formik.setFieldValue("fileId", "")}>
          Clear Selection
        </Button>
      )}
      {props.formik.values.fileId === "" && (
        <Button
          onClick={() =>
            pushModal(ChooseFileModal, {
              onSelect: (uuid) => {
                props.formik.setFieldValue("fileId", uuid);
              },
            })
          }
        >
          Upload or Select Media
        </Button>
      )}
    </FormControl>
  );
}
