import { SelectProps } from "@chakra-ui/react";
import React from "react";
import { useUserInfo } from "../context/UserInfoContext";
import { LoadingSelect } from "./LoadingSelect";

interface Props extends Omit<SelectProps, "onChange"> {
  onChangeCallback: (value: string) => void;
}

export function RedditAccountSelect(props: Props) {
  const userInfo = useUserInfo();

  return (
    <LoadingSelect
      {...props}
      values={userInfo.state.currentPlan.redditAccounts}
      renderer={(choice) => (
        <option key={choice.username}>{choice.username}</option>
      )}
    ></LoadingSelect>
  );
}
