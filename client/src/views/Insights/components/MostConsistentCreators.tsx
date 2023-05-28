import { Badge, HStack, IconButton, Link, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiExternalLink } from "react-icons/fi";
import { MostConsistentCreatorData } from "../../../api/subreddits";
import RPTable, { Column } from "../../../components/RPTable";
import { useIsDesktop } from "../../../hooks/desktop";

interface ConsistentContentCreatorsProps {
  rows: MostConsistentCreatorData[];
}

export function MostConsistentCreators(props: ConsistentContentCreatorsProps) {
  const isDesktop = useIsDesktop();

  const externalLinkTransformer = (row: MostConsistentCreatorData) => (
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

  const columns: Column<MostConsistentCreatorData>[] = isDesktop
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
          header: "Top posts",
          transformer: (row) => row.total_posts.toLocaleString(),
          align: "center",
        },
        {
          header: "",
          transformer: externalLinkTransformer,
        },
      ]
    : [
        {
          header: "Title (Number of top posts)",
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
                <Text fontSize={"xs"}>{row.total_posts.toLocaleString()}</Text>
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
