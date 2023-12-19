import {
  Badge,
  HStack,
  IconButton,
  Link,
  Stack,
  TableProps,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import { FiExternalLink } from "react-icons/fi";
import RpTable, { Column } from "../../../components/BaseTable";
import { TopTitleDataWithAuthor } from "../../../model/insights";
import { FaRegCopy } from "react-icons/fa";
import { useIsDesktop } from "../../../hooks/desktop";
import { useApplicationContext } from "../../../context/UserInfoContext";

type Variant = "subreddit" | "creator";

interface Props extends TableProps {
  variant: Variant;
  data: TopTitleDataWithAuthor[];
}

// TODO (PD-18): For the "creator" variant, add a dropdown that allows filtering by Subreddit
export function TopTitlesTable(props: Props) {
  const { variant, data, ...tableProps } = props;

  const isDesktop = useIsDesktop();
  const appContext = useApplicationContext();

  const useOldReddit = appContext.user.settings.link_to_old_reddit;

  const externalLinkTransformer = (row: TopTitleDataWithAuthor) => (
    <>
      <IconButton
        aria-label="go to post on Reddit"
        as={Link}
        href={
          useOldReddit
            ? `https://old.reddit.com${row.permalink}`
            : `https://reddit.com${row.permalink}`
        }
        icon={<FiExternalLink />}
        isExternal
        variant="ghost"
      />
      {row.nsfw && <Badge colorScheme="red">NSFW</Badge>}
    </>
  );
  const columns: Column<TopTitleDataWithAuthor>[] = isDesktop
    ? [
        {
          header: "Title",
          transformer: (row) => <TitleComponent text={row.title} />,
          maxWidth: "md",
          whiteSpace: "normal",
        },
        {
          header: "Score",
          transformer: (row) => row.score.toLocaleString(),
        },
        // {
        //   header: variant == "subreddit" ? "Author" : "Subreddit",
        //   transformer: (row) =>
        //     variant == "subreddit" ? (
        //       <Link
        //         as={RouterLink}
        //         to={Paths.CreatorInsights + `?user=${row.author}`}
        //       >
        //         {row.author}
        //       </Link>
        //     ) : (
        //       <Link
        //         as={RouterLink}
        //         to={Paths.SubredditInsights + `?name=${row.subreddit}`}
        //       >
        //         {row.subreddit}
        //       </Link>
        //     ),
        // },
        {
          header: "",
          transformer: externalLinkTransformer,
        },
      ]
    : [
        {
          header: "Title (Score)",
          whiteSpace: "normal",
          transformer: (row) => (
            <Stack>
              <HStack justify="space-between">
                <Text>{row.title}</Text>
                <IconButton
                  aria-label="go to post on Reddit"
                  as={Link}
                  href={
                    useOldReddit
                      ? `https://old.reddit.com${row.permalink}`
                      : `https://reddit.com${row.permalink}`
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
      keyGetter={(row) => row.permalink}
      rows={data}
      tableProps={{ ...tableProps, whiteSpace: "normal" }}
    />
  );
}

interface TitleComponentProps {
  text: string;
}

function TitleComponent(props: TitleComponentProps) {
  const [buttonsVisible, setButtonsVisible] = React.useState(false);
  return (
    <HStack
      onMouseOut={() => setButtonsVisible(false)}
      onMouseOver={() => setButtonsVisible(true)}
      spacing={1}
    >
      <Text fontWeight="medium">{props.text}</Text>
      {buttonsVisible && (
        <Tooltip label="Copy title" placement="top">
          <IconButton
            aria-label="Copy title"
            icon={<FaRegCopy />}
            onClick={() => navigator.clipboard.writeText(props.text)}
            size="xs"
            variant="ghost"
          />
        </Tooltip>
      )}
    </HStack>
  );
}
