import { Badge, IconButton, Link, Text } from "@chakra-ui/react";
import React from "react";
import { FiExternalLink } from "react-icons/fi";
import { MostConsistentCreatorData } from "../../../api/subreddits";
import RPTable, { Column } from "../../../components/RPTable";

interface ConsistentContentCreatorsProps {
  rows: MostConsistentCreatorData[];
}

export function MostConsistentCreators(props: ConsistentContentCreatorsProps) {
  const columns: Column<MostConsistentCreatorData>[] = [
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
      header: "Number of top posts",
      transformer: (row) => row.total_posts.toLocaleString(),
      align: "center",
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
