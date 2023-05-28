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
import RPTable, { Column } from "../../../components/RPTable";
import { TopTitleDataWithAuthor } from "../../../model/insights";
import { FaRegCopy } from "react-icons/fa";
import { useIsDesktop } from "../../../hooks/desktop";

type Variant = "subreddit" | "creator";

interface Props extends TableProps {
  variant: Variant;
  data: TopTitleDataWithAuthor[];
}

// TODO (PD-18): For the "creator" variant, add a dropdown that allows filtering by Subreddit
export function TopTitlesTable(props: Props) {
  const { variant, data, ...tableProps } = props;

  const isDesktop = useIsDesktop();

  const externalLinkTransformer = (row: TopTitleDataWithAuthor) => (
    <>
      <IconButton
        isExternal
        as={Link}
        href={`https://reddit.com${row.permalink}`}
        variant={"ghost"}
        aria-label={`go to post on Reddit`}
        icon={<FiExternalLink />}
      />
      {row.nsfw && <Badge colorScheme={"red"}>NSFW</Badge>}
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
              <HStack justify={"space-between"}>
                <Text>{row.title}</Text>
                <IconButton
                  isExternal
                  as={Link}
                  href={`https://reddit.com${row.permalink}`}
                  variant={"ghost"}
                  aria-label={`go to post on Reddit`}
                  icon={<FiExternalLink />}
                  size={"sm"}
                />
              </HStack>
              <HStack justify={"space-between"}>
                <Text fontSize={"xs"}>{row.score.toLocaleString()}</Text>
                {row.nsfw && (
                  <Badge colorScheme={"red"} size="sm">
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
      rows={data}
      keyGetter={(row) => row.permalink}
      tableProps={{ ...tableProps, whiteSpace: "normal" }}
    ></RPTable>
  );
}

interface TitleComponentProps {
  text: string;
}

function TitleComponent(props: TitleComponentProps) {
  const [buttonsVisible, setButtonsVisible] = React.useState(false);
  return (
    <HStack
      spacing={1}
      onMouseOver={() => setButtonsVisible(true)}
      onMouseOut={() => setButtonsVisible(false)}
    >
      <Text fontWeight="medium">{props.text}</Text>
      {buttonsVisible && (
        <Tooltip placement="top" hasArrow label="Copy title">
          <IconButton
            variant={"ghost"}
            size="xs"
            icon={<FaRegCopy />}
            aria-label="Copy title"
            onClick={() => navigator.clipboard.writeText(props.text)}
          />
        </Tooltip>
      )}
    </HStack>
  );
}
