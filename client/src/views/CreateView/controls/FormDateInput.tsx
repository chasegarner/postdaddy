import { FormControl, FormErrorMessage } from "@chakra-ui/react";
import React from "react";
import DatePickerInput from "../../../components/DatePickerInput";
import { nowWithTimezoneOffset } from "../../../utilities/date";
import { CreateStandalonePostState } from "../../../model/standalone";
import { FormikProps } from "formik";

type FormikWithDayField = Pick<CreateStandalonePostState, "day">;

interface Props<T extends FormikWithDayField> {
  formik: FormikProps<T>;
  timezone: string | undefined;
}

export function FormDateInput<T extends FormikWithDayField>(props: Props<T>) {
  const fromDate = nowWithTimezoneOffset(props.timezone);
  const toDate = fromDate.plus({ year: 5 });

  return (
    <FormControl
      isInvalid={
        props.formik.touched.day === true &&
        props.formik.errors.day !== undefined
      }
    >
      <DatePickerInput
        fromDate={fromDate.toJSDate()}
        id="day"
        onDateChange={(day) => {
          props.formik.setFieldValue("day", day, true);
          props.formik.setFieldTouched("day", true, false);
        }}
        toDate={toDate.toJSDate()}
        value={props.formik.values.day}
      />
      <FormErrorMessage>{props.formik.errors.day as string}</FormErrorMessage>
    </FormControl>
  );
}
