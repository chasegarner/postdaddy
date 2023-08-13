import React from "react";
import { Card } from "../../../components/Card";
import {
  Box,
  HStack,
  SimpleGrid,
  Text,
  TextProps,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import { HiCheckCircle } from "react-icons/hi";

export function CommonFeaturesView() {
  return (
    <Card>
      <Text fontSize="2xl" fontWeight="bold">
        Included in all plans
      </Text>
      <SimpleGrid columns={{ base: 1, lg: 2 }} mt="5" spacing="5">
        <FeatureItem>
          Full post validation to eliminate post failures
        </FeatureItem>
        <FeatureItem>
          Bulk scheduling with spreadsheets to accelerate your workflow
        </FeatureItem>
        <FeatureItem>Post analytics to track your performance</FeatureItem>
        <FeatureItem>
          Access to the subreddit insights to quickly discover trends
        </FeatureItem>
        <FeatureItem>
          Top content overviews for all subreddits to get inspired
        </FeatureItem>
        <FeatureItem>Much more on the way!</FeatureItem>
      </SimpleGrid>
    </Card>
  );
}

function FeatureItem(props: TextProps) {
  return (
    <HStack>
      <Box
        as={HiCheckCircle}
        color={mode("blue.500", "blue.300")}
        flexShrink={0}
        fontSize="xl"
      />
      <Text fontWeight="medium" {...props} />
    </HStack>
  );
}
