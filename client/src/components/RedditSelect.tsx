import { SelectProps } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import { useUserInfo } from "../context/UserInfoContext";
import { Paths } from "../routes";
import { LoadingSelect } from "./LoadingSelect";

interface Props {
  onChangeCallback: (value: string) => void;
  value: string | undefined;
  selectProps?: Omit<SelectProps, "onChange">;
  showAddNewAccount: boolean;
}

export function RedditAccountSelect(props: Props) {
  const userInfo = useUserInfo();
  const navigate = useNavigate();
  const connectionLimit =
    userInfo.state.currentPlan.limits?.redditAccountConnectionLimit ?? 0;
  const numberOfExistingConnections =
    userInfo.state.currentPlan.redditAccounts?.length ?? 0;
  const canHaveMoreAccounts = connectionLimit < numberOfExistingConnections;
  return (
    <LoadingSelect
      {...props}
      value={props.value}
      values={userInfo.state.currentPlan.redditAccounts}
      renderer={(account) => (
        <option key={account.username}>{account.username}</option>
      )}
      additionalValues={
        props.showAddNewAccount && canHaveMoreAccounts
          ? [
              {
                value: "Add a new Reddit account...",
                onChange: (value) => navigate(Paths.RedditAccounts),
              },
            ]
          : undefined
      }
    ></LoadingSelect>
  );
}
