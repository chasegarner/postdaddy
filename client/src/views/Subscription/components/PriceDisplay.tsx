import { Flex, HStack, Spinner, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { Price } from "../../../api/context";
import { formatCurrency } from "../../../utilities/string";

interface PriceDisplayProps {
  price: Price | undefined;
  monthly: boolean;
  salePrice?: Price | string;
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
        <HStack spacing={0}>
          <Text as="s" fontSize="4xl" letterSpacing="tight" lineHeight="1">
            {formatCurrency(price.amount / 100, price.currency, 0)}
          </Text>
          {typeof activePrice === "string" && (
            <Text alignSelf="flex-end" fontSize="lg">
              {monthly ? "/month" : "/year"}
            </Text>
          )}
        </HStack>
      )}
      <HStack spacing="1">
        <Text fontSize="5xl" letterSpacing="tight" lineHeight="1">
          {typeof activePrice !== "string" &&
            formatCurrency(activePrice.amount / 100, activePrice.currency, 0)}
          {typeof activePrice === "string" && activePrice}
        </Text>
        {typeof activePrice !== "string" && (
          <Text alignSelf="flex-end" fontSize="2xl" marginStart="1">
            {monthly ? "/month" : "/year"}
          </Text>
        )}
      </HStack>
    </Stack>
  );
}
