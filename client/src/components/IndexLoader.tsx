import { Center, Spinner, Stack, Text, useInterval } from "@chakra-ui/react";
import React from "react";

interface LoaderProps {
  reload: () => void;
  subredditName: string;
  firstTime: boolean;
}

export function IndexLoader(props: LoaderProps) {
  useInterval(() => {
    props.reload();
  }, 3000);
  return (
    <Center height="32">
      <Stack spacing={8} mt={8} align={"center"}>
        <Spinner size={"xl"} />
        {!props.firstTime && (
          <Text>
            Loading insights for{" "}
            <Text as="span" fontWeight={"semibold"}>
              r/{props.subredditName}
            </Text>
            ...
          </Text>
        )}
        {props.firstTime && (
          <Stack align={"center"} spacing={2}>
            <Text textAlign={"center"} fontWeight={"medium"}>
              PostDaddy is analyzing{" "}
              <Text as="span" fontWeight={"bold"}>
                r/{props.subredditName}
              </Text>{" "}
              for the first time.
            </Text>
            <Text>This may take up to a minute.</Text>
          </Stack>
        )}
      </Stack>
    </Center>
  );
}
