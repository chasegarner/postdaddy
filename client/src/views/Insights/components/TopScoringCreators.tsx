import { Badge, HStack, IconButton, Link, Stack, Text } from "@chakra-ui/react";
import React from "react";
import { FiExternalLink } from "react-icons/fi";
import { HighestScoringCreatorData } from "../../../api/subreddits";
import RpTable, { Column } from "../../../components/BaseTable";
import { useIsDesktop } from "../../../hooks/desktop";
import { useApplicationContext } from "../../../context/UserInfoContext";

interface Props {
  rows: HighestScoringCreatorData[];
}

export function TopScoringCreators(props: Props) {
  const isDesktop = useIsDesktop();
  const appContext = useApplicationContext();

  const useOldReddit = appContext.user.settings.link_to_old_reddit;

  const externalLinkTransformer = (row: HighestScoringCreatorData) => (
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
  const columns: Column<HighestScoringCreatorData>[] = isDesktop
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
                <Text fontSize="xs">{row.score.toLocaleString()}</Text>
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
