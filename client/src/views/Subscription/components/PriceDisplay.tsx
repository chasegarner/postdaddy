import { Flex, HStack, Spinner, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { formatCurrency } from "../../../utils";
import { Price } from "../../../api/context";

interface PriceDisplayProps {
  price: Price | undefined;
  monthly: boolean;
  salePrice?: Price;
}

export function PriceDisplay(props: PriceDisplayProps) {
  const { price, salePrice, monthly } = props;

  if (price === undefined) {
    return (
      <Flex align="center" fontWeight="extrabold" justify="center" my="5">
        <Spinner />
      </Flex>
    );
  }

  const activePrice = salePrice ?? price;

  return (
    <Stack align="center" fontWeight="extrabold" justify="center" my="5">
      {salePrice && (
        <Text as="s" fontSize="4xl" letterSpacing="tight" lineHeight="1">
          {formatCurrency(price.amount / 100, price.currency, 0)}
        </Text>
      )}
      <HStack spacing="1">
        <Text fontSize="5xl" letterSpacing="tight" lineHeight="1">
          {formatCurrency(activePrice.amount / 100, activePrice.currency, 0)}
        </Text>
        <Text alignSelf="flex-end" fontSize="2xl" marginStart="1">
          {monthly ? "/month" : "/year"}
        </Text>
      </HStack>
    </Stack>
  );
}
