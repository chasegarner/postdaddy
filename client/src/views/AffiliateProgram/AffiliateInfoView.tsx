import {
  Button,
  Center,
  Container,
  Grid,
  GridItem,
  Heading,
  HStack,
  Icon,
  Stack,
  Text,
  useColorModeValue,
} from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "@/hooks/desktop";
import { Card } from "@/components/Card";
import {
  FaCalendarCheck,
  FaCheck,
  FaExternalLinkAlt,
  FaMoneyBill,
} from "react-icons/fa";
import { IconType } from "react-icons";
import { FaRepeat } from "react-icons/fa6";

type AffiliateBenefit = { title: string; body: string; icon: IconType };

const benefits: (AffiliateBenefit & { id: string })[] = [
  {
    id: "simple",
    icon: FaCheck,
    title: "Simple Passive Income",
    body: "Sign up for our program, share your affiliate link with your contacts, and automatically get paid for referrals!",
  },
  {
    id: "commissions",
    icon: FaRepeat,
    title: "Recurring 30% Commissions",
    body: "PostDaddy values our loyal affiliates. We pay the most generous recurring rates in the entire space!",
  },
  {
    id: "window",
    icon: FaCalendarCheck,
    title: "180 Day Referral Window",
    body: "Your referrals don't have to subscribe immediately. You'll be credited if they purchase within 180 days of using your link.",
  },
  // Or Dashboard and Tracking...
  {
    id: "payouts",
    icon: FaMoneyBill,
    title: "Regular Payouts",
    body: "Get paid twice a month for every customer you refer to us!",
  },
];

export function AffiliateInfoView() {
  const isDesktop = useIsDesktop();

  const textColor = useColorModeValue("gray.600", "gray.400");
  const linkColor = useColorModeValue("blue.600", "blue.200");

  return (
    <Container maxW="7xl" px="8" py={isDesktop ? 16 : 8}>
      <Heading
        as="h1"
        fontWeight="semibold"
        size={isDesktop ? "lg" : "sm"}
        textAlign="center"
      >
        Make Money with PostDaddy
      </Heading>
      <Text
        fontSize={isDesktop ? "xl" : "lg"}
        fontWeight="medium"
        mt="4"
        mx="auto"
        textAlign="center"
        color={textColor}
        maxWidth={"2xl"}
      >
        Love PostDaddy? Share it with other creators and earn a recurring
        commission for each new customer you refer!
      </Text>
      <Stack mt={6} spacing={10}>
        <Center>
          <HStack spacing={4}>
            <Button
              rightIcon={<FaExternalLinkAlt />}
              size={isDesktop ? "xl" : "lg"}
              colorScheme="blue"
              as="a"
              href="https://affiliates.lemonsqueezy.com/programs/postdaddy"
              target="_blank"
            >
              Sign Up
            </Button>
            <Button
              size={isDesktop ? "xl" : "lg"}
              variant={"outline"}
              as="a"
              href="https://postdaddy.com/affiliate-terms/"
              target="_blank"
            >
              Terms & Conditions
            </Button>
          </HStack>
        </Center>
        <Grid mt={4} gap="10" templateColumns={isDesktop ? "1fr 1fr" : "1fr"}>
          {benefits.map((benefit) => (
            <GridItem key={benefit.id}>
              <BenefitCard
                title={benefit.title}
                body={benefit.body}
                icon={benefit.icon}
              />
            </GridItem>
          ))}
        </Grid>
      </Stack>
    </Container>
  );
}

function BenefitCard({ title, body, icon }: AffiliateBenefit) {
  return (
    <Card height="100%">
      <Stack>
        <Icon mb="3" h={10} w={10} as={icon} />
        <Text fontSize="xl" fontWeight="semibold">
          {title}
        </Text>
        <Text>{body}</Text>
      </Stack>
    </Card>
  );
}
