import {
  Box,
  BoxProps,
  Button,
  Flex,
  List,
  ListItem,
  ListItemProps,
  Stack,
  Text,
  useColorModeValue as mode,
  Icon,
} from "@chakra-ui/react";
import * as React from "react";
import { PriceDisplay } from "./PriceDisplay";
import { Price } from "../../../api/context";
import { FaRegCheckCircle } from "react-icons/fa";

const PricingDetail = (props: ListItemProps) => {
  const { children, ...rest } = props;
  return (
    <ListItem display="flex" alignItems="center" fontWeight="medium" {...rest}>
      <Icon as={FaRegCheckCircle} color={mode("blue.500", "blue.300")} />
      <Text as="span" ml="4" display="inline-block">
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

const SelectedBadge = (props: BoxProps) => (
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
      maxW="md"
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
  selected?: boolean;
  current?: boolean;
  name: string;
  description: string;
  price: Price | undefined;
  salePrice?: Price;
  monthly: boolean;
  plan: string;
  selectAction?: () => void;
  disabled: boolean;
  buttonText?: string;
}

export const PricingCard = (props: PricingCardProps) => {
  const {
    features,
    name,
    description,
    price,
    salePrice,
    popular,
    selected,
    current,
    monthly,
    plan,
    disabled,
    selectAction,
    buttonText,
    ...rest
  } = props;

  return (
    <PricingWrapper height={"100%"} highlight={popular} {...rest}>
      {popular && <PopularBadge>Most Popular</PopularBadge>}
      {current && <SelectedBadge>Current Subscription</SelectedBadge>}
      {selected && <SelectedBadge>Selected Subscription</SelectedBadge>}

      <Stack height={"100%"} justify={"space-between"}>
        <Box mb="6">
          <Flex direction="column" justify="center">
            <Text
              fontFamily={"heading"}
              align="center"
              fontSize="2xl"
              fontWeight="bold"
            >
              {name}
            </Text>
            <PriceDisplay
              monthly={monthly}
              price={price}
              salePrice={salePrice}
            />
            {buttonText && (
              <Button
                minH="3.5rem"
                rounded="lg"
                fontWeight="bold"
                colorScheme={"green"}
                mt="4"
                w="100%"
                onClick={selectAction}
                isDisabled={disabled}
              >
                {buttonText}
              </Button>
            )}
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
