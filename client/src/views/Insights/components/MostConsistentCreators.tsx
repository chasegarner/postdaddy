import { Badge, HStack, IconButton, Link, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiExternalLink } from "react-icons/fi";
import { MostConsistentCreatorData } from "../../../api/subreddits";
import RpTable, { Column } from "../../../components/BaseTable";
import { useIsDesktop } from "../../../hooks/desktop";
import { useApplicationContext } from "../../../context/UserInfoContext";

interface ConsistentContentCreatorsProps {
  rows: MostConsistentCreatorData[];
}

export function MostConsistentCreators(props: ConsistentContentCreatorsProps) {
  const isDesktop = useIsDesktop();
  const appContext = useApplicationContext();

  const useOldReddit = appContext.user.settings.link_to_old_reddit;

  const externalLinkTransformer = (row: MostConsistentCreatorData) => (
    <>
      <IconButton
        aria-label={`go to u/${row.author} on Reddit`}
        as={Link}
        href={
          useOldReddit
            ? `https://old.reddit.com/u/${row.author}`
            : `https://reddit.com/u/${row.author}`
        }
        icon={<FiExternalLink />}
        isExternal
        variant="ghost"
      />
      {row.nsfw && <Badge colorScheme="red">NSFW</Badge>}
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
            <Text fontWeight="medium">{row.author}</Text>
          ),
          // </Link>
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
              <HStack justify="space-between">
                <Text>{row.author}</Text>
                <IconButton
                  aria-label={`go to u/${row.author} on Reddit`}
                  as={Link}
                  href={
                    useOldReddit
                      ? `https://old.reddit.com/u/${row.author}`
                      : `https://reddit.com/u/${row.author}`
                  }
                  icon={<FiExternalLink />}
                  isExternal
                  size="sm"
                  variant="ghost"
                />
              </HStack>
              <HStack justify="space-between">
                <Text fontSize="xs">{row.total_posts.toLocaleString()}</Text>
                {row.nsfw && (
                  <Badge colorScheme="red" size="sm">
                    NSFW
                  </Badge>
                )}
              </HStack>
            </Stack>
          ),
        },
      ];
  return (
    <RpTable
      columns={columns}
      keyGetter={(row) => row.author}
      rows={props.rows}
    />
  );
}
