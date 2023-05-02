import { SelectProps } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import {
  hasUserMaxxedRedditConnections,
  useApplicationContext,
} from "../context/UserInfoContext";
import { Paths } from "../routes";
import { LoadingSelect } from "./LoadingSelect";

interface Props {
  onChangeCallback: (value: string) => void;
  value: string | undefined;
  selectProps?: Omit<SelectProps, "onChange">;
  showAddNewAccount: boolean;
}

export function RedditAccountSelect(props: Props) {
  const appContext = useApplicationContext();
  const navigate = useNavigate();
  const { accountsMaxed } = hasUserMaxxedRedditConnections(appContext);
  return (
    <LoadingSelect
      {...props}
      value={props.value}
      values={appContext.context.reddit.accounts}
      renderer={(account) => (
        <option key={account.username}>{account.username}</option>
      )}
      additionalValues={
        props.showAddNewAccount && !accountsMaxed
          ? [
              {
                value: "Add a new Reddit account...",
                onChange: (value) => navigate(Paths.ConnectedAccounts),
              },
            ]
          : undefined
      }
    ></LoadingSelect>
  );
}
