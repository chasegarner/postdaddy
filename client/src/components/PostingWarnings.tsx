import { Stack } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import { useApplicationData } from "../context/ApplicationStateContext";
import { Paths } from "../routes";
import { Banner } from "./Banner";

interface Props {
  newPost: boolean;
}

export function PostingWarnings(props: Props) {
  const appData = useApplicationData();
  const navigate = useNavigate();

  const show = appData.context.reddit.accounts.length === 0;

  if (!show) {
    return null;
  }

  return (
    <Stack mb={8} spacing={6}>
      <Banner
        allowClose={false}
        buttonOnClick={() => navigate(Paths.ConnectedAccounts)}
        buttonTitle="Connect account"
        description="You must connect a Reddit account to schedule posts."
        rounded
        status="warning"
        title="No Reddit accounts connected"
      />
    </Stack>
  );
}
