import {
  Collapse,
  Divider,
  Flex,
  FormControl,
  FormErrorMessage,
  FormLabel,
  Stack,
  Switch,
  Textarea,
} from "@chakra-ui/react";
import React from "react";
import { FormikType } from "../shared";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  formik: FormikType;
}

export function FormIncludeComment(props: Props) {
  const isDesktop = useIsDesktop();

  return (
    <Stack
      backgroundColor="bg-surface"
      borderRadius="lg"
      borderWidth="1px"
      spacing={0}
    >
      <Stack direction={isDesktop ? "row" : "column"} spacing="5" padding={4}>
        <OptionFormControl isDesktop={isDesktop}>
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

function OptionFormControl({
  children,
  isDesktop,
}: {
  children: React.ReactNode;
  isDesktop: boolean;
}) {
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
