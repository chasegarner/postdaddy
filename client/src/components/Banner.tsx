import {
  Alert,
  AlertDescription,
  AlertProps,
  AlertTitle,
  Button,
  HStack,
  Icon,
  Stack,
  StackProps,
} from "@chakra-ui/react";
import * as React from "react";
import { FiInfo } from "react-icons/fi";

interface Props {
  title: string;
  description: string | React.ReactElement;
  allowClose: boolean;
  buttonTitle?: string;
  status: AlertProps["status"];
  rounded?: boolean;
  buttonOnClick?: () => void;
  hstackProps?: StackProps;
}

export function Banner(props: Props) {
  return (
    <Alert
      as={HStack}
      status={props.status}
      borderRadius={props.rounded ? "xl" : "none"}
      justifyContent={"space-between"}
      alignContent="center"
      py={4}
      {...props.hstackProps}
    >
      <Stack
        width={"100%"}
        spacing={4}
        direction={{ base: "column", md: "row" }}
        align={{ base: "stretch", md: "center" }}
        justify={"space-between"}
      >
        <HStack spacing={4}>
          <Icon w={10} h={10} as={FiInfo} />
          <Stack spacing={"0.5"}>
            <AlertTitle>{props.title}</AlertTitle>
            <AlertDescription>{props.description}</AlertDescription>
          </Stack>
        </HStack>
        {props.buttonTitle !== undefined && (
          <Button
            flexShrink={0}
            onClick={props.buttonOnClick}
            variant="outline"
          >
            {props.buttonTitle}
          </Button>
        )}
      </Stack>
    </Alert>
  );
}
