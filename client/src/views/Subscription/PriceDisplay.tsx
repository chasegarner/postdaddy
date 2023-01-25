import { Flex, HStack, Spinner, Stack, Text } from "@chakra-ui/react";
import React from "react";

interface PriceDisplayProps {
  currency: string | undefined;
  price: number | undefined;
  monthly: boolean;
  salePrice?: number;
}

export const PriceDisplay = (props: PriceDisplayProps) => {
  const { currency, price, salePrice, monthly } = props;

  if (price === undefined || currency === undefined) {
    return (
      <Flex
        w="100%"
        align="center"
        justify="center"
        my="5"
        fontWeight="extrabold"
      >
        <Spinner />
      </Flex>
    );
  }

  if (salePrice) {
    return (
      <Flex
        w="100%"
        align="center"
        justify="center"
        my="5"
        fontWeight="extrabold"
      >
        {" "}
        <Stack align={"center"} justify={"center"}>
          <Text as="s" fontSize="4xl" lineHeight="1" letterSpacing="tight">
            {currency}
            {price / 100}
          </Text>
          <HStack spacing={"1"}>
            {" "}
            <Text fontSize="5xl" lineHeight="1" letterSpacing="tight">
              {currency}
              {salePrice / 100}
            </Text>
            <Text fontSize="2xl" marginStart="1" alignSelf="flex-end">
              {monthly ? "/month" : "/year"}
            </Text>
          </HStack>
        </Stack>
      </Flex>
    );
  }
  return (
    <Flex
      w="100%"
      align="center"
      justify="center"
      my="5"
      fontWeight="extrabold"
    >
      {/* <Text fontSize="72px" lineHeight="1" letterSpacing="tight">
      {currency}{price}
      </Text> */}
      {salePrice === undefined && (
        <>
          {" "}
          <Text fontSize="5xl" lineHeight="1" letterSpacing="tight">
            {currency}
            {price / 100}
          </Text>
          <Text fontSize="2xl" marginStart="1" alignSelf="flex-end">
            {monthly ? "/month" : "/year"}
          </Text>
        </>
      )}
    </Flex>
  );
};
