import { FormControl, FormErrorMessage, FormLabel } from "@chakra-ui/react";
import React from "react";
import DatePickerInput from "../../../components/DatePickerInput";
import { nowWithTimezoneOffset } from "../../../utilities/date";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
  timezone: string | undefined;
}

export function FormDateInput(props: Props) {
  const fromDate = nowWithTimezoneOffset(props.timezone);
  const toDate = fromDate.plus({ year: 5 });

  return (
    <FormControl
      isInvalid={
        props.formik.touched.day === true &&
        props.formik.errors.day !== undefined
      }
    >
      <FormLabel userSelect={"none"}>
        Post Date (
        {props.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone})
      </FormLabel>
      {/* <Stack dir="row"> */}
      <DatePickerInput
        id="day"
        onDateChange={(day) => {
          props.formik.setFieldValue("day", day, true);
          props.formik.setFieldTouched("day", true, false);
        }}
        value={props.formik.values.day}
        fromDate={fromDate.toJSDate()}
        toDate={toDate.toJSDate()}
      />
      {/* <IconButton aria-label="Magic scheduler" icon={<FaMagic/>}></IconButton>
        </Stack> */}
      <FormErrorMessage>{props.formik.errors.day as string}</FormErrorMessage>
    </FormControl>
  );
}
