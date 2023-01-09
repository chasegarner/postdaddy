import {
  Box,
  BoxProps,
  Button,
  createIcon,
  Flex,
  HStack,
  List,
  ListItem,
  ListItemProps,
  Spinner,
  Stack,
  Text,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import * as React from "react";
import { useNavigate } from "react-router-dom";
import { SubscriptionTier } from "../../model/subscriptions";
import { Paths } from "../../routes";

const CheckIcon = createIcon({
  viewBox: "0 0 17 12",
  d: "M0 5.82857L1.64571 4.11429L5.48571 7.2L14.8114 0L16.4571 1.71429L5.48571 12L0 5.82857Z",
});

const PricingDetail = (props: ListItemProps) => {
  const { children, ...rest } = props;
  return (
    <ListItem
      display="flex"
      alignItems="flex-start"
      fontWeight="medium"
      maxW="260px"
      {...rest}
    >
      <CheckIcon mr="4" mt="1" color={mode("blue.500", "blue.300")} />
      <Text as="span" display="inline-block">
        {children}
      </Text>
    </ListItem>
  );
};

const PopularBadge = (props: BoxProps) => (
  <Box
    whiteSpace="nowrap"
    top="-4"
    left="50%"
    transform="translateX(-50%)"
    pos="absolute"
    rounded="md"
    fontWeight="bold"
    fontSize="sm"
    px="4"
    py="1"
    textTransform="uppercase"
    bg="blue.500"
    color="white"
    {...props}
  />
);

interface PriceDisplayProps {
  currency: string | undefined;
  price: number | undefined;
  monthly: boolean;
  salePrice?: number;
}

const PriceDisplay = (props: PriceDisplayProps) => {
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

const PricingWrapper = (props: BoxProps & { highlight?: boolean }) => {
  const { highlight, ...rest } = props;

  const popularStyles: BoxProps = {
    borderWidth: "2px",
    borderColor: "blue.500",
    zIndex: 1,
    px: "8",
    pt: "12",
    pb: "10",
    top: { lg: "-8" },
  };

  const styles = highlight ? popularStyles : null;

  return (
    <Box
      w="full"
      maxW="md"
      mx="auto"
      bg={mode("white", "gray.700")}
      px="10"
      pt="8"
      pb="8"
      rounded="lg"
      shadow="base"
      position="relative"
      {...styles}
      {...rest}
    />
  );
};

interface PricingCardProps extends BoxProps {
  features: string[];
  popular?: boolean;
  name: string;
  description: string;
  price: number | undefined;
  salePrice?: number;
  monthly: boolean;
  tier: SubscriptionTier;
}

export const PricingCard = (props: PricingCardProps) => {
  const {
    features,
    name,
    description,
    price,
    salePrice,
    popular,
    monthly,
    tier,
    ...rest
  } = props;

  const navigate = useNavigate();

  return (
    <PricingWrapper height={"100%"} highlight={popular} {...rest}>
      {popular && <PopularBadge>Most Popular</PopularBadge>}

      <Stack height={"100%"} justify={"space-between"}>
        <Box mb="6">
          <Flex direction="column" justify="center">
            <Text align="center" fontSize="2xl" fontWeight="bold">
              {name}
            </Text>
            <PriceDisplay
              monthly={monthly}
              currency="$"
              price={price}
              salePrice={salePrice}
            />
            <Button
              minH="3.5rem"
              rounded="lg"
              fontWeight="bold"
              colorScheme={"green"}
              mt="8"
              w="100%"
              onClick={() => {
                navigate(
                  Paths.CreateNewSubscription +
                    `?tier=${tier}&period=${monthly ? "monthly" : "annual"}`
                );
              }}
            >
              Upgrade Now
            </Button>
            <Text
              align="center"
              mt="2"
              color={mode("gray.600", "gray.400")}
              maxW="16rem"
              mx="auto"
            >
              {description}
            </Text>
          </Flex>

          <List stylePosition="outside" mt="8" spacing={4}>
            {features.map((feature, idx) => (
              <PricingDetail key={idx}>{feature}</PricingDetail>
            ))}
          </List>
        </Box>
      </Stack>
    </PricingWrapper>
  );
};
