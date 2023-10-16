import React from "react";
import { Stack, Text } from "@chakra-ui/react";
import { IResult } from "ua-parser-js";

type Props = {
  data: IResult;
};

export function UserAgentDataRow(props: Props) {
  const { data } = props;

  const deviceInfo = `${data.device.vendor} ${data.device.type} ${data.device.model} (${data.cpu.architecture})`;
  const systemInfo = `${data.os.name} ${data.os.version}`;
  const browserInfo = `${data.browser.name} ${data.browser.version}`;

  return (
    <Stack>
      <Text>{deviceInfo}</Text>
    </Stack>
  );
}
