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
  selectProps?: Omit<SelectProps, "onChange" | "value">;
  showAddNewAccount: boolean;
}

export function RedditAccountSelect(props: Props) {
  const { value, onChangeCallback, selectProps, showAddNewAccount } = props;

  const appContext = useApplicationContext();
  const navigate = useNavigate();
  const { accountsMaxed } = hasUserMaxxedRedditConnections(appContext);

  const accountIsConnected =
    value === "" ||
    appContext.context.reddit.accounts.find(
      (item) => item.username.toLowerCase() === value?.toLowerCase(),
    );

  return (
    <LoadingSelect
      selectProps={selectProps}
      value={value}
      onChangeCallback={onChangeCallback}
      additionalValues={
        showAddNewAccount && !accountsMaxed
          ? [
              {
                value: "Add a new Reddit account...",
                onChange: () => navigate(Paths.ConnectedAccounts),
              },
            ]
          : undefined
      }
      renderer={(account) => (
        <option key={account.username} value={account.username}>
          {account.username}
          {account.linked ? "" : " (Not Authorized)"}
        </option>
      )}
      values={
        accountIsConnected
          ? appContext.context.reddit.accounts
          : [
              ...appContext.context.reddit.accounts,
              {
                username: value,
                linked: false,
              },
            ]
      }
    />
  );
}
