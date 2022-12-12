import { Text } from "@chakra-ui/react";
import React from "react";
import {
  getContentUploadUrlParameters,
  SignedUploadParameters,
} from "../../api/content";
import { Uploader } from "../../components/uploader/Uploader";

export function MyContentView() {
  const [params, setParams] = React.useState<
    SignedUploadParameters | undefined
  >();

  async function generateParameters() {
    const [success, response] = await getContentUploadUrlParameters();

    if (success) {
      setParams(response.params);
    }
  }

  React.useEffect(() => {
    generateParameters();
  }, []);

  if (params === undefined) {
    return <Text>Not loaded yet</Text>;
  }

  return (
    <>
      <Uploader expire={params.expire} signature={params.signature} />
    </>
  );
}
