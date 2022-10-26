import { FormControl, FormLabel, Select } from "@chakra-ui/react";
import React from "react";
import { LinkFlair } from "../../../api/subreddits";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  linkFlair: LinkFlair[] | undefined;
}

export function FormPostFlair(props: Props) {
  return (
    <FormControl>
      <FormLabel>Flair</FormLabel>
      <Select
        backgroundColor="bg-surface"
        isDisabled={
          props.linkFlair === undefined || props.linkFlair.length === 0
        }
      >
        <option>(none)</option>
        {props.linkFlair &&
          props.linkFlair.map((item) => {
            return (
              <option key={item.id}>{item.t === "t" ? item.v : item.f}</option>
            );
          })}
      </Select>
    </FormControl>
  );
}
