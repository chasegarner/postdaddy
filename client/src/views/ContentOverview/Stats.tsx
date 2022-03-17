import { Box, Container, SimpleGrid } from "@chakra-ui/react";
import React from "react";
import { SimpleStat } from "../../components/SimpleStat";

const stats = [
  { label: "Total Subscribers", value: "71,887" },
  { label: "Avg. Open Rate", value: "56.87%" },
  { label: "Avg. Click Rate", value: "12.87%" },
];

export function Stats() {
  return (
    <Box as="section" py={{ base: "4", md: "8" }}>
      <Container>
        <SimpleGrid columns={{ base: 1, md: 3 }} gap={{ base: "5", md: "6" }}>
          {stats.map(({ label, value }) => (
            <SimpleStat key={label} label={label} value={value} />
          ))}
        </SimpleGrid>
      </Container>
    </Box>
  );
}
