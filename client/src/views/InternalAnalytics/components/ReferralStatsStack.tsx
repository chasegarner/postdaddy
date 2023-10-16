import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import { Grid, GridItem, Stat, StatLabel, StatNumber } from "@chakra-ui/react";
import { Card } from "../../../components/Card";

type Props = {};

export function ReferralStatsStack(props: Props) {
  const isDesktop = useIsDesktop();
  return (
    <Grid
      gap={6}
      gridAutoRows="1fr"
      templateColumns={isDesktop ? "1fr 1fr 1fr" : "1fr 1fr"}
    >
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Sign Ups</StatLabel>
            <StatNumber>0</StatNumber>
          </Stat>
        </Card>
      </GridItem>
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Conversions</StatLabel>
            <StatNumber>0</StatNumber>
          </Stat>
        </Card>
      </GridItem>
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Conversion Rate</StatLabel>
            <StatNumber>0</StatNumber>
          </Stat>
        </Card>
      </GridItem>
    </Grid>
  );
}
