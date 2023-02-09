import {
  Box,
  Container,
  Heading,
  Icon,
  SimpleGrid,
  Square,
  Stack,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import React from "react";
import { BiSupport } from "react-icons/bi";
import { FaAccessibleIcon, FaExpandAlt, FaPaintBrush } from "react-icons/fa";
import { FiCalendar, FiTool, FiTrendingUp, FiUsers } from "react-icons/fi";
import { IoRocketSharp } from "react-icons/io5";

const features = [
  {
    name: "Schedule Posts",
    description: "Schedule posts on Reddit up to 5 years in advance!",
    icon: FiCalendar,
  },
  // {
  //   name: "Collaborate with Teams",
  //   description:
  //     "Invite your team members to create content, and set permissions on what your teammates can do.",
  //   icon: FiUsers,
  // },
  {
    name: "Discover Trends",
    description:
      "See what content like yours is trending, and discover the best times to post.",
    icon: FiTrendingUp,
  },
  {
    name: "Curate with a Modern UI",
    description:
      "Other Reddit tools are cluttered and confusing. PostDaddy is powerful without feeling overwhelming.",
    icon: FiTool,
  },
  {
    name: "Use on Desktop or Mobile",
    description:
      "PostDaddy is optimized for all platforms so you can schedule in the office or on the go.",
    icon: FaExpandAlt,
  },
  {
    name: "Full Support",
    description: "Paid plans come with standard or priority support.",
    icon: BiSupport,
  },
];

export function Features() {
  return (
    <Box as="section" bg="bg-surface">
      <Container py={{ base: "16", md: "24" }}>
        <Stack spacing={{ base: "12", md: "16" }}>
          <Stack
            spacing={{ base: "4", md: "5" }}
            align="center"
            textAlign="center"
          >
            <Stack spacing="3">
              <Text
                fontSize={{ base: "sm", md: "md" }}
                fontWeight="semibold"
                color="accent"
              >
                Features
              </Text>
              <Heading
                size={useBreakpointValue(
                  { base: "sm", md: "md" },
                  { fallback: "md" }
                )}
              >
                The world's most powerful Reddit utility.
              </Heading>
            </Stack>
            <Text color="muted" fontSize={{ base: "lg", md: "xl" }} maxW="3xl">
              Schedule posts, gain insights, discover trends, and more.
            </Text>
          </Stack>
          <SimpleGrid
            columns={{ base: 1, md: 2, lg: 3 }}
            columnGap={8}
            rowGap={{ base: 10, md: 16 }}
          >
            {features.map((feature) => (
              <Stack
                key={feature.name}
                spacing={{ base: "4", md: "5" }}
                align="center"
                textAlign="center"
              >
                <Square
                  size={{ base: "10", md: "12" }}
                  bg="accent"
                  color="inverted"
                  borderRadius="lg"
                >
                  <Icon as={feature.icon} boxSize={{ base: "5", md: "6" }} />
                </Square>
                <Stack spacing={{ base: "1", md: "2" }}>
                  <Text fontSize={{ base: "lg", md: "xl" }} fontWeight="medium">
                    {feature.name}
                  </Text>
                  <Text color="muted">{feature.description}</Text>
                </Stack>
              </Stack>
            ))}
          </SimpleGrid>
        </Stack>
      </Container>
    </Box>
  );
}
