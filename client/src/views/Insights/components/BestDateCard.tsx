import {
  Link,
  Stat,
  StatHelpText,
  StatLabel,
  StatNumber,
  Text,
} from "@chakra-ui/react";
import { DateTime } from "luxon";
import React from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "../../../components/Card";

interface Props {
  subreddit: string;
  rank: number;
  bestTime: {
    day: number;
    hour: number;
    minute: number;
  };
  use24HourTime: boolean;
  onClick: () => void;
}

export function BestDateCard(props: Props) {
  const navigate = useNavigate();
  const { rank, bestTime, subreddit, use24HourTime, onClick } = props;

  const date = DateTime.now().startOf("week").plus({ days: bestTime.day }).set({
    hour: bestTime.hour,
    minute: bestTime.minute,
    second: 0,
    millisecond: 0,
  });

  return (
    <Card flex={1}>
      <Stat>
        <StatLabel>#{rank} best</StatLabel>
        <StatNumber>
          <Text>
            {date.setLocale(navigator.language).toLocaleString({
              weekday: "long",
            })}
          </Text>
          <Text whiteSpace={"nowrap"}>
            {date.setLocale(navigator.language).toLocaleString({
              hour: "numeric",
              minute: "numeric",
              hour12: !use24HourTime,
            })}
          </Text>
        </StatNumber>
        <StatHelpText as={Link} onClick={onClick}>
          Schedule Post
        </StatHelpText>
      </Stat>
    </Card>
  );
}
