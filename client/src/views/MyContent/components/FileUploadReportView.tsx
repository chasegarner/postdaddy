import { Center, Spinner, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { getUploadStatus, GetUploadStatusResponse } from "../../../api/content";
import { LrUploadedFile } from "../../../components/uploader/Uploader";
import { sleep } from "../../../utils";

interface Props {
  files: LrUploadedFile[];
  uuids: string[];
}

export function FileUploadReportView(props: Props) {
  const [codes, setCodes] = React.useState<
    GetUploadStatusResponse | "error" | undefined
  >(undefined);

  React.useEffect(() => {
    getStatusForUploads();
  }, []);

  async function getStatusForUploads() {
    await sleep(5000);

    const [success, response] = await getUploadStatus(props.uuids);

    if (success) {
      setCodes(response);
    } else {
      setCodes("error");
    }
  }

  return (
    <Stack minHeight="30vh">
      {codes === undefined && (
        <Center minHeight="30vh">
          <Spinner size="xl" />
        </Center>
      )}
      {codes === "error" && (
        <Text>There was an error fetching the status of your uploads.</Text>
      )}
      {codes !== undefined &&
        codes !== "error" &&
        codes.items.map((item, index) => {
          if (item === null) {
            // eslint-disable-next-line react/no-array-index-key -- Nothing else to use as a key
            return <Text key={index}>Upload not processed/found</Text>;
          }
          if ("code" in item) {
            return (
              <Text key={item.id}>
                Upload {item.id} is {item.code}
              </Text>
            );
          }
          return <Text key={item.id}>{item.filename}</Text>;
        })}
    </Stack>
  );
}
