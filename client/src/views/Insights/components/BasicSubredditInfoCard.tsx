import { HStack, Image, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { Card } from "../../../components/Card";

interface Props {
  name: string;
  title: string;
  description: string;
  imageUrl: string;
}

export function BasicSubredditInfoCard(props: Props) {
  return (
    <Card>
      <HStack spacing={6}>
        <Image src={props.imageUrl} boxSize={"100px"} />
        <Stack>
          <Text>{props.name}</Text>
          <Text>{props.title}</Text>
          <Text>{props.description}</Text>
        </Stack>
      </HStack>
    </Card>
  );
}
