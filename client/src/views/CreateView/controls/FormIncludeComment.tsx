import {
  Collapse,
  Divider,
  FormControl,
  FormErrorMessage,
  FormLabel,
  Stack,
  Switch,
  Textarea,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithCommentFields = Pick<
  CreateStandalonePostState,
  "addComment" | "comment"
>;

interface Props<T extends FormikWithCommentFields> {
  formik: FormikProps<T>;
}

export function FormIncludeComment<T extends FormikWithCommentFields>(
  props: Props<T>,
) {
  const isDesktop = useIsDesktop();

  return (
    <Stack
      backgroundColor="bg-surface"
      borderRadius="lg"
      borderWidth="1px"
      spacing={0}
    >
      <Stack direction={isDesktop ? "row" : "column"} spacing="5" padding={4}>
        <OptionFormControl>
          <FormLabel htmlFor="add-a-comment" mb="0" userSelect="none">
            Include a Comment
          </FormLabel>
          <Switch
            id="add-a-comment"
            isChecked={props.formik.values.addComment}
            size="md"
            {...props.formik.getFieldProps("addComment")}
          />
        </OptionFormControl>
      </Stack>
      <Collapse in={props.formik.values.addComment} animateOpacity>
        <Divider />
        <Stack padding={4}>
          <FormControl
            isInvalid={
              props.formik.touched.comment === true &&
              props.formik.errors.comment !== undefined
            }
          >
            <Textarea
              backgroundColor="bg-surface"
              id="comment"
              {...props.formik.getFieldProps("comment")}
              placeholder="Comment body"
            />
            <FormErrorMessage>
              {props.formik.errors.comment as string}
            </FormErrorMessage>
          </FormControl>
        </Stack>
      </Collapse>
    </Stack>
  );
}

function OptionFormControl({ children }: { children: React.ReactNode }) {
  return (
    <FormControl
      alignItems="center"
      display="flex"
      justifyContent={"space-between"}
    >
      {children}
    </FormControl>
  );
}
