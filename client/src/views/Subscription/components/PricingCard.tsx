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

function PricingDetail(props: ListItemProps) {
  const { children, ...rest } = props;
  return (
    <ListItem alignItems="center" display="flex" fontWeight="medium" {...rest}>
      <Icon as={FaRegCheckCircle} color={mode("blue.500", "blue.300")} />
      <Text as="span" display="inline-block" ml="4">
        {children}
      </Text>
    </ListItem>
  );
}

function HighlightBadge(props: BoxProps) {
  return (
    <Box
      bg="blue.500"
      color="white"
      fontSize="sm"
      fontWeight="bold"
      left="50%"
      pos="absolute"
      px="4"
      py="1"
      rounded="md"
      textTransform="uppercase"
      top="-4"
      transform="translateX(-50%)"
      whiteSpace="nowrap"
      {...props}
    />
  );
}

function PricingWrapper(props: BoxProps & { highlight?: boolean }) {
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
      bg={mode("white", "gray.700")}
      maxW="md"
      pb="8"
      position="relative"
      pt="8"
      px="10"
      rounded="lg"
      shadow="base"
      {...styles}
      {...rest}
    />
  );
}

interface PricingCardProps extends BoxProps {
  features: string[];
  popular?: boolean;
  selected?: boolean;
  current?: boolean;
  name: string;
  description: string;
  price: Price | undefined;
  salePrice?: Price | string;
  monthly: boolean;
  plan: string;
  selectAction: (() => void) | (() => Promise<void>);
  disabled: boolean;
  buttonText?: string;
  cancelButtonText?: string;
  cancelButtonAction?: () => void;
}

export function PricingCard(props: PricingCardProps) {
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
    cancelButtonText,
    cancelButtonAction,
    ...rest
  } = props;

  const [loading, setLoading] = React.useState(false);

  return (
    <PricingWrapper height="100%" highlight={popular} {...rest}>
      {popular && <HighlightBadge>Most Popular</HighlightBadge>}
      {current && <HighlightBadge>Current Subscription</HighlightBadge>}
      {selected && <HighlightBadge>Selected Subscription</HighlightBadge>}

      <Stack height="100%" justify="space-between">
        <Box mb="6">
          <Flex direction="column" justify="center">
            <Text
              align="center"
              fontFamily="heading"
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
            <Text
              align="center"
              color={mode("gray.600", "gray.400")}
              mb="2"
              mx="auto"
            >
              {description}
            </Text>
            {buttonText && (
              <Button
                colorScheme="green"
                fontWeight="bold"
                isDisabled={disabled}
                minH="3.5rem"
                mt="4"
                isLoading={loading}
                onClick={async () => {
                  setLoading(true);
                  await selectAction();
                  setLoading(false);
                }}
                rounded="lg"
                w="100%"
              >
                {buttonText}
              </Button>
            )}
            {cancelButtonText && (
              <Button
                fontSize="sm"
                mt={2}
                onClick={cancelButtonAction}
                variant="ghost"
                isDisabled={loading}
              >
                {cancelButtonText}
              </Button>
            )}
          </Flex>

          <List mt="8" spacing={4} stylePosition="outside">
            {features.map((feature) => (
              <PricingDetail key={feature}>{feature}</PricingDetail>
            ))}
          </List>
        </Box>
      </Stack>
    </PricingWrapper>
  );
}
