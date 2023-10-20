import React from "react";
import { Text } from "@chakra-ui/react";
import { IResult } from "ua-parser-js";

type Props = {
  data: IResult | undefined;
};

export function UserAgentDataRow(props: Props) {
  const { data } = props;

  if (data === undefined) {
    return <Text>Unknown</Text>;
  }

  const systemInfo =
    data.os.name === "Mac OS" ? "macOS" : `${data.os.name} ${data.os.version}`;
  const browserInfo = `${data.browser.name} ${data.browser.version}`;

  return (
    <>
      <Text fontSize={"sm"} fontWeight={"semibold"}>
        {systemInfo}, {browserInfo}
      </Text>
    </>
  );
}
