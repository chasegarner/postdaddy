import {
  FormControl,
  FormErrorMessage,
  FormLabel,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import { LinkFlair } from "@/api/subreddits";
import { FlairSelect } from "@/views/CreateView/components/FlairSelect";
import { CreateStandalonePostState } from "@/model/standalone";
import { FormikProps } from "formik";

type FormikWithPostFlairField = Pick<CreateStandalonePostState, "flairId">;

interface Props<T extends FormikWithPostFlairField> {
  formik: FormikProps<T>;
  subredditName: string;
  linkFlair: LinkFlair[] | "error" | undefined;
  onSelect?: (flair: LinkFlair | undefined) => void;
  mode: "label" | "placeholder";
}

export function FormPostFlair<T extends FormikWithPostFlairField>(
  props: Props<T>,
) {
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
      isInvalid={props.formik.errors.flairId !== undefined}
      zIndex={1}
    >
      {props.mode === "label" && <FormLabel userSelect="none">Flair</FormLabel>}
      {props.linkFlair !== "error" && (
        <FlairSelect
          flair={props.linkFlair}
          isInvalid={props.formik.errors.flairId !== undefined}
          onSelect={(flair) => {
            props.formik.setFieldValue("flairId", flair?.id);
            props.onSelect?.(flair);
          }}
          selectedFlair={
            props.linkFlair === undefined
              ? undefined
              : getSelectedFlair(props.linkFlair)
          }
          placeholderText={
            props.linkFlair === undefined
              ? "Flair"
              : props.linkFlair.length === 0
              ? `(flair not available in r/${props.subredditName})`
              : "(none)"
          }
        />
      )}
      {props.linkFlair === "error" && (
        <Tooltip
          placement="bottom-start"
          label="Flair failed to load. Subreddit may not exist or Reddit may be temporarily unavailable."
        >
          <span>
            <FlairSelect
              flair={[]}
              onSelect={() => {}}
              selectedFlair={undefined}
              placeholderText="(flair unavailable)"
            />
          </span>
        </Tooltip>
      )}
      <FormErrorMessage>
        {props.formik.errors.flairId as string}
      </FormErrorMessage>
    </FormControl>
  );
}
