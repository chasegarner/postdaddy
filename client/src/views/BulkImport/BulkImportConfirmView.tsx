import React from "react";
import RPTable, { Column } from "../../components/RPTable";
import { PostStub } from "../../model/posts";

interface Props {
  postData: PostStub[] | undefined;
}

export function BulkImportConfirmView(props: Props) {
  return <RPTable columns={columns} rows={props.postData}></RPTable>;
}

const columns: Column<PostStub>[] = [
  {
    header: "Title",
    transformer: (data) => {
      return data.contents.title;
    },
  },
  {
    header: "Content",
    transformer: (data) => {
      return data.contents.link || data.contents.content;
    },
  },
  {
    header: "Subreddit",
    transformer: (data) => {
      return `r/${data.contents.subreddit}`;
    },
  },
];
