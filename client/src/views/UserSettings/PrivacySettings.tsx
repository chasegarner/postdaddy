import { Stack, StackProps } from "@chakra-ui/react";
import React from "react";
import { getImgurPosts, ImgurPost } from "../../api/imgur";
import { Card } from "../../components/Card";
import { HeadingGroup } from "./HeadingGroup";

export function PrivacySettings(props: StackProps) {
  const [imgurPosts, setImgurPosts] = React.useState<ImgurPost[] | undefined>();

  async function loadImgurPosts() {
    const [success, response] = await getImgurPosts();

    if (success) {
      setImgurPosts(response.posts);
    }
  }

  React.useEffect(() => {
    loadImgurPosts();
  }, []);

  return (
    <Stack as="section" spacing="6" {...props}>
      <HeadingGroup
        title={"Imgur Posts"}
        size="xs"
        description={"View and delete your content posted to Imgur."}
      />
      <Card></Card>
    </Stack>
  );
}

function NoContentView() {}
