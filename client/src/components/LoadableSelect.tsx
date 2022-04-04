import React from "react";
import { Select, SelectProps, Skeleton } from "@chakra-ui/react";
import { Loadable, stateSpecificGet } from "../loadable";
import { RedditAccount } from "../context/UserInfoContext";

interface Props extends SelectProps {
  path: string;
  onChangeCallback: (value: string) => void;
}

export const LoadableSelect = (props: Props) => {
  const [contents, updateContents] = React.useState<
    Loadable<RedditAccount[] | undefined>
  >({
    loading: "uninitalized",
  });

  React.useEffect(() => {
    if (contents.loading === "uninitalized") {
      stateSpecificGet(props.path, {}, updateContents);
    }
  }, [contents.loading, props.path]);

  return (
    <Skeleton isLoaded={contents.loading === "complete"}>
      <Select
        {...props}
        onChange={(event) => props.onChangeCallback(event.target.value)}
      >
        {contents.loading === "complete" &&
          contents.result === "success" &&
          contents.data &&
          contents.data.map((choice: RedditAccount) => {
            return <option key={choice.username}>{choice.username}</option>;
          })}
      </Select>
    </Skeleton>
  );
};

export default LoadableSelect;
