import { Badge, HStack, IconButton, Link, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiExternalLink } from "react-icons/fi";
import { HighestScoringCreatorData } from "../../../api/subreddits";
import RPTable, { Column } from "../../../components/RPTable";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props {
  rows: HighestScoringCreatorData[];
}

export function TopScoringCreators(props: Props) {
  const isDesktop = useIsDesktop();

  const externalLinkTransformer = (row: HighestScoringCreatorData) => (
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
  );

  const columns: Column<HighestScoringCreatorData>[] = isDesktop
    ? [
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
          transformer: externalLinkTransformer,
        },
      ]
    : [
        {
          header: "Creator (Total Score)",
          transformer: (row) => (
            <Stack>
              <HStack justify={"space-between"}>
                <Text>{row.author}</Text>
                <IconButton
                  isExternal
                  as={Link}
                  href={`https://reddit.com/u/${row.author}`}
                  variant={"ghost"}
                  aria-label={`go to u/${row.author} on Reddit`}
                  icon={<FiExternalLink />}
                  size="sm"
                />
              </HStack>
              <HStack justify={"space-between"}>
                <Text fontSize={"xs"}>{row.score.toLocaleString()}</Text>
                {row.nsfw && (
                  <Badge size="sm" colorScheme={"red"}>
                    NSFW
                  </Badge>
                )}
              </HStack>
            </Stack>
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
