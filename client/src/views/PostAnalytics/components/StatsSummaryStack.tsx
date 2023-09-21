import { Grid, GridItem, Stat, StatLabel, StatNumber } from "@chakra-ui/react";
import React from "react";
import { BaseAnalytics } from "../../../api/analytics";
import { Card } from "../../../components/Card";
import { useIsDesktop } from "../../../hooks/desktop";
import { roundToDecimalPlaces } from "../../../utilities/number";

interface Props {
  summary: BaseAnalytics;
}

export function StatsSummaryStack(props: Props) {
  const isDesktop = useIsDesktop();
  const { summary } = props;
  return (
    <Grid
      gap={6}
      gridAutoRows="1fr"
      templateColumns={isDesktop ? "1fr 1fr 1fr 1fr 1fr" : "1fr 1fr"}
    >
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Posts Scheduled</StatLabel>
            <StatNumber>{summary.posts.toLocaleString()}</StatNumber>
          </Stat>
        </Card>
      </GridItem>
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Total Score</StatLabel>
            <StatNumber>{summary.score.toLocaleString()}</StatNumber>
          </Stat>
        </Card>
      </GridItem>
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Average Score/Post</StatLabel>
            <StatNumber>
              {(summary.posts === 0
                ? 0
                : roundToDecimalPlaces(summary.score / summary.posts, 1)
              ).toLocaleString()}
            </StatNumber>
          </Stat>
        </Card>
      </GridItem>
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Comments Received</StatLabel>
            <StatNumber>{summary.comments.toLocaleString()}</StatNumber>
          </Stat>
        </Card>
      </GridItem>
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>Average Comments/Post</StatLabel>
            <StatNumber>
              {(summary.posts === 0
                ? 0
                : roundToDecimalPlaces(summary.comments / summary.posts, 1)
              ).toLocaleString()}
            </StatNumber>
          </Stat>
        </Card>
      </GridItem>
    </Grid>
  );
}
