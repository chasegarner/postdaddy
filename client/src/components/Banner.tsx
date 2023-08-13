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
      alignContent="center"
      as={HStack}
      borderRadius={props.rounded ? "xl" : "none"}
      justifyContent="space-between"
      py={4}
      status={props.status}
      {...props.hstackProps}
    >
      <Stack
        align={{ base: "stretch", md: "center" }}
        direction={{ base: "column", md: "row" }}
        justify="space-between"
        spacing={4}
        width="100%"
      >
        <HStack spacing={4}>
          <Icon as={FiInfo} h={10} w={10} />
          <Stack spacing="0.5">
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
