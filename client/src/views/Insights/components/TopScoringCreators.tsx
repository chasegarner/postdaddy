import { Badge, IconButton, Link, Text } from "@chakra-ui/react";
import React from "react";
import { FiExternalLink } from "react-icons/fi";
import { HighestScoringCreatorData } from "../../../api/subreddits";
import RPTable, { Column } from "../../../components/RPTable";

interface Props {
  rows: HighestScoringCreatorData[];
}

export function TopScoringCreators(props: Props) {
  const columns: Column<HighestScoringCreatorData>[] = [
    {
      header: "Creator",
      transformer: (row) => (
        // <Link
        //   as={RouterLink}
        //   to={Paths.CreatorInsights + `?user=${row.author}`}
        // >
        <Text fontWeight={"medium"}>{row.author}</Text>
        // </Link>
      ),
    },
    {
      header: "Total Score",
      transformer: (row) => row.score.toLocaleString(),
    },
    {
      header: "",
      transformer: (row) => (
        <>
          <IconButton
            isExternal
            as={Link}
            href={`https://reddit.com/u/${row.author}`}
            variant={"ghost"}
            aria-label={`go to u/${row.author} on Reddit`}
            icon={<FiExternalLink />}
          />
          {row.nsfw && <Badge colorScheme={"red"}>NSFW</Badge>}
        </>
      ),
    },
  ];
  return (
    <RPTable
      columns={columns}
      rows={props.rows}
      keyGetter={(row) => row.author}
    />
  );
}
