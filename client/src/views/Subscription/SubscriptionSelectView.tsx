import {
  Box,
  Heading,
  SimpleGrid,
  Text,
  useColorModeValue as mode,
} from "@chakra-ui/react";
import * as React from "react";
import { NiceBanner } from "../../components/NiceBanner";
import { DurationSwitcher } from "./DurationSwitcher";
import { PricingCard } from "./PricingCard";
import { FaStar } from "react-icons/fa";

export const SubscriptionSelectView = () => {
  return (
    <Box as="section" bg={mode("gray.50", "gray.800")} py="20">
      <Heading as="h1" size="xl" fontWeight="bold" textAlign={{ sm: "center" }}>
        Save time with Agent!
      </Heading>
      <Text
        mt="4"
        mx="auto"
        fontSize="xl"
        color={mode("gray.600", "gray.400")}
        textAlign={{ sm: "center" }}
      >
        Plus Agent today and get introductory pricing locked in for the lifetime
        of your subscription! For a limited time, get our unlimited plans
      </Text>
      <DurationSwitcher mt="8" mb={10} />
      <NiceBanner
        title="Save up to 50% off on Agent for a limited time!"
        icon={FaStar}
      >
        From now until March 2023, get Agent at introductory pricing for
        lifetime of your subscription when you sign up.
      </NiceBanner>
      <SimpleGrid
        alignItems="flex-start"
        mt={6}
        columns={{ base: 1, lg: 4 }}
        spacing={{ base: "12", lg: "8" }}
      >
        <PricingCard
          name="Personal"
          description="For Reddit power users."
          price={20}
          salePrice={10}
          features={[
            "Schedule up to 150 posts per month",
            "Link 1 of your personal Reddit accounts",
            "Access to basic support (within 3 business days)",
            "Powerful new features on the way",
          ]}
        />
        <PricingCard
          name="Personal Premium"
          description="Ideal for solo entrepraneurs."
          price={50}
          salePrice={30}
          features={[
            "Schedule up to 1,000 posts per month",
            "Link up to 3 of your personal Reddit accounts",
            "Access to Smart Campaigns",
            "Access to basic support (within 3 business days)",
            "Powerful new features on the way",
          ]}
        />
        <PricingCard
          name="Small Business"
          description="Combine the power of search with the job board at a discounted rate."
          price={100}
          salePrice={50}
          features={[
            "Schedule unlimited posts per month",
            "Link up to 15 Reddit accounts",
            "Access to Smart Campaigns",
            "Team support with up to 5 users",
            "Access to premium support (within 1 business day)",
            "Powerful new features on the way",
          ]}
        />
        <PricingCard
          name="Enterprise"
          description="Combine the power of search with the job board at a discounted rate."
          price={250}
          salePrice={100}
          features={[
            "Schedule unlimited posts per month",
            "Link up to 30 Reddit accounts",
            "Access to Smart Campaigns",
            "Team support with up to 50 users",
            "Access to premium support (within 1 business day)",
            "Powerful new features on the way",
          ]}
        />
      </SimpleGrid>
    </Box>
  );
};
