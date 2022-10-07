import { Badge, IconButton, Link } from "@chakra-ui/react";
import React from "react";
import { Link as RouterLink } from "react-router-dom";
import { FiExternalLink } from "react-icons/fi";
import RPTable, { Column } from "../../../components/RPTable";
import { TopTitleDataWithAuthor } from "../../../model/insights";
import { Paths } from "../../../routes";

type Variant = "subreddit" | "creator";

interface Props {
  variant: Variant;
  data: TopTitleDataWithAuthor[];
}

// TODO: For the "creator" variant, add a dropdown that allows filtering by Subreddit
export function TopTitlesTable(props: Props) {
  const columns: Column<TopTitleDataWithAuthor>[] = [
    {
      header: "Title",
      transformer: (row) => row.title,
    },
    {
      header: "Score",
      transformer: (row) => row.score.toLocaleString(),
    },
    {
      header: props.variant == "subreddit" ? "Author" : "Subreddit",
      transformer: (row) =>
        props.variant == "subreddit" ? (
          <Link
            as={RouterLink}
            to={Paths.CreatorInsights + `?user=${row.author}`}
          >
            {row.author}
          </Link>
        ) : (
          <Link
            as={RouterLink}
            to={Paths.SubredditInsights + `?name=${row.subreddit}`}
          >
            {row.subreddit}
          </Link>
        ),
    },
    {
      header: "",
      transformer: (row) => (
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
      ),
    },
  ];
  return <RPTable columns={columns} rows={props.data}></RPTable>;
}
