import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Select,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import { LinkFlair } from "../../../api/subreddits";
import { FlairSelect } from "../components/FlairSelect";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  linkFlair: LinkFlair[] | "error" | undefined;
  onSelect?: (flair: LinkFlair | undefined) => void;
}

export function FormPostFlair(props: Props) {
  React.useEffect(() => {
    if (
      props.linkFlair !== undefined &&
      props.linkFlair !== "error" &&
      !getSelectedFlair(props.linkFlair)
    ) {
      props.formik.setFieldValue("flairId", undefined);
    }
  }, [props.linkFlair]);

  function getSelectedFlair(flair: LinkFlair[]) {
    return flair.find(
      (currentFlair) => currentFlair.id === props.formik.values.flairId,
    );
  }

  return (
    <FormControl
      zIndex={1}
      isInvalid={props.formik.errors.flairId !== undefined}
    >
      <FormLabel userSelect={"none"}>Flair</FormLabel>
      {props.linkFlair !== "error" && (
        <FlairSelect
          flair={props.linkFlair}
          selectedFlair={
            props.linkFlair === undefined
              ? undefined
              : getSelectedFlair(props.linkFlair)
          }
          onSelect={(flair) => {
            props.formik.setFieldValue("flairId", flair?.id);
            props.onSelect?.(flair);
          }}
          isInvalid={props.formik.errors.flairId !== undefined}
        />
      )}
      {props.linkFlair === "error" && (
        <Tooltip
          hasArrow
          label="Flair failed to load. Reddit may be unavailable."
        >
          <span>
            <FlairSelect
              flair={[]}
              selectedFlair={undefined}
              onSelect={() => {}}
            />
          </span>
        </Tooltip>
      )}
      <FormErrorMessage>{props.formik.errors.flairId}</FormErrorMessage>
    </FormControl>
  );
}
