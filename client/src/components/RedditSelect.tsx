import { SelectProps } from "@chakra-ui/react";
import React from "react";
import { useUserInfo } from "../context/UserInfoContext";
import { LoadingSelect } from "./LoadingSelect";

interface Props {
  onChangeCallback: (value: string) => void;
  value: string | undefined;
  selectProps?: Omit<SelectProps, "onChange">;
}

export function RedditAccountSelect(props: Props) {
  const userInfo = useUserInfo();
  return (
    <LoadingSelect
      {...props}
      value={props.value}
      values={userInfo.state.currentPlan.redditAccounts}
      renderer={(choice) => (
        <option key={choice.username}>{choice.username}</option>
      )}
    ></LoadingSelect>
  );
}
