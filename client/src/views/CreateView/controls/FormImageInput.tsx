import {
  FormControl,
  FormHelperText,
  FormLabel,
  Input,
} from "@chakra-ui/react";
import React from "react";
import { ImgurDropzone } from "../../../components/ImgurDropzone";
import { FormikType } from "../shared";

interface Props {
  formik: FormikType;
}

export function FormImageInput(props: Props) {
  return (
    <FormControl>
      <FormLabel htmlFor="link">Image Upload</FormLabel>
      <Input {...props.formik.getFieldProps("fileId")} />
      {/* <ImgurDropzone
        onUploadComplete={(link) => {
          props.formik.setFieldValue("imageLink", link, true);
        }}
        onUploadFailure={() => alert("Upload failed. Try again later.")}
        onDeleteClick={() => props.formik.setFieldValue("imageLink", "", true)}
      /> */}
      {/* <FormHelperText>Images are anonymously uploaded to imgur.</FormHelperText> */}
    </FormControl>
  );
}
