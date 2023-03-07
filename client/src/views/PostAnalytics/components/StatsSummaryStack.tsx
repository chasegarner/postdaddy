import { HStack, Stat, StatLabel, StatNumber } from "@chakra-ui/react";
import React from "react";
import { BaseAnalytics } from "../../../api/analytics";
import { Card } from "../../../components/Card";

interface Props {
  summary: BaseAnalytics;
}

export function StatsSummaryStack(props: Props) {
  const { summary } = props;
  return (
    <HStack spacing={6}>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Posts Scheduled</StatLabel>
          <StatNumber>{summary.posts.toLocaleString()}</StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Total Score</StatLabel>
          <StatNumber>{summary.score.toLocaleString()}</StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Average Score/Post</StatLabel>
          <StatNumber>
            {(summary.posts === 0
              ? 0
              : summary.score / summary.posts
            ).toLocaleString()}
          </StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Comments Received</StatLabel>
          <StatNumber>{summary.comments.toLocaleString()}</StatNumber>
        </Stat>
      </Card>
      <Card flex="1 1 0%">
        <Stat>
          <StatLabel>Average Comments/Post</StatLabel>
          <StatNumber>
            {(summary.posts === 0
              ? 0
              : summary.comments / summary.posts
            ).toLocaleString()}
          </StatNumber>
        </Stat>
      </Card>
    </HStack>
  );
}
