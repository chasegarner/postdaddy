import { Stack } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import { useApplicationContext } from "../context/UserInfoContext";
import { Paths } from "../routes";
import { Banner } from "./Banner";

interface Props {
  newPost: boolean;
}

export function PostingWarnings(props: Props) {
  const appContext = useApplicationContext();
  const navigate = useNavigate();

  return (
    <Stack spacing={"6"} mb="6">
      {appContext.context.reddit.accounts.length === 0 && (
        <Banner
          title="No Reddit accounts connected"
          status="warning"
          description="You must connect a Reddit account to schedule posts."
          allowClose={false}
          buttonTitle={"Connect account"}
          buttonOnClick={() => navigate(Paths.ConnectedAccounts)}
          rounded={true}
        />
      )}
    </Stack>
  );
}
