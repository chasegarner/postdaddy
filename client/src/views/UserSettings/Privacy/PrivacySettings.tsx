import { Stack, StackProps } from "@chakra-ui/react";
import React from "react";
import { HeadingGroup } from "../HeadingGroup";
import { ImgurPostView } from "./ImgurPostView";

export function PrivacySettings(props: StackProps) {
  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        title={"Imgur Posts"}
        size="xs"
        description={"View and delete your content posted to Imgur."}
      />
      <ImgurPostView />
    </Stack>
  );
}
