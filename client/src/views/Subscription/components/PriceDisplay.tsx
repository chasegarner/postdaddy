import { Flex, HStack, Spinner, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { formatCurrency } from "../../../utils";
import { Price } from "../../../api/context";

interface PriceDisplayProps {
  price: Price | undefined;
  monthly: boolean;
  salePrice?: Price;
}

export const PriceDisplay = (props: PriceDisplayProps) => {
  const { price, salePrice, monthly } = props;

  if (price === undefined) {
    return (
      <Flex align="center" justify="center" my="5" fontWeight="extrabold">
        <Spinner />
      </Flex>
    );
  }

  if (salePrice) {
    return (
      <Flex align="center" justify="center" my="5" fontWeight="extrabold">
        {" "}
        <Stack align={"center"} justify={"center"}>
          <Text as="s" fontSize="4xl" lineHeight="1" letterSpacing="tight">
            {formatCurrency(price.amount / 100, price.currency, 0)}
          </Text>
          <HStack spacing={"1"}>
            {" "}
            <Text fontSize="5xl" lineHeight="1" letterSpacing="tight">
              {formatCurrency(salePrice.amount / 100, salePrice.currency, 0)}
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
    <Flex align="center" justify="center" my="5" fontWeight="extrabold">
      {/* <Text fontSize="72px" lineHeight="1" letterSpacing="tight">
      {currency}{price}
      </Text> */}
      {salePrice === undefined && (
        <>
          {" "}
          <Text fontSize="5xl" lineHeight="1" letterSpacing="tight">
            {formatCurrency(price.amount / 100, price.currency, 0)}
          </Text>
          <Text fontSize="2xl" marginStart="1" alignSelf="flex-end">
            {monthly ? "/month" : "/year"}
          </Text>
        </>
      )}
    </Flex>
  );
};
