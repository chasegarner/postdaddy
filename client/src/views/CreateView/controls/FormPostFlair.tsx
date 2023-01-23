import { FormControl, FormLabel, Select } from "@chakra-ui/react";
import React from "react";
import { LinkFlair } from "../../../api/subreddits";
import { FlairSelect } from "../components/FlairSelect";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  linkFlair: LinkFlair[] | undefined;
  onSelect?: (flair: LinkFlair | undefined) => void;
}

export function FormPostFlair(props: Props) {
  React.useEffect(() => {
    if (props.linkFlair !== undefined && !getSelectedFlair()) {
      props.formik.setFieldValue("flairId", undefined);
    }
  }, [props.linkFlair]);

  function getSelectedFlair() {
    return props.linkFlair?.find(
      (currentFlair) => currentFlair.id === props.formik.values.flairId
    );
  }

  return (
    <FormControl>
      <FormLabel>Flair</FormLabel>
      <FlairSelect
        flair={props.linkFlair}
        selectedFlair={getSelectedFlair()}
        onSelect={(flair) => {
          props.formik.setFieldValue("flairId", flair?.id);
          props.onSelect?.(flair);
        }}
      />
    </FormControl>
  );
}
