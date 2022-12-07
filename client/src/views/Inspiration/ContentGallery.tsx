import React from "react";
import Masonry, { ResponsiveMasonry } from "react-responsive-masonry";
import { ContentGridItem } from "./ContentGridItem";
import { SubredditMediaData } from "../../model/insights";
import { runSimpleGetRequest } from "../../utils";
import { useUserInfo } from "../../context/UserInfoContext";
import { LoadingView } from "../LoadingView";

interface Props {
  data: SubredditMediaData[];
}

export function ContentGallery(props: Props) {
  // const [base, sm, md] = useToken("breakpoints", ["base", "sm", "md"]);
  // console.log(`${base} ${sm} ${md}`)

  const userInfo = useUserInfo();

  const prefix = userInfo.state.userInfo.settings?.link_to_old_reddit
    ? "https://old.reddit.com"
    : "https://www.reddit.com";

  const [links, setLinks] = React.useState<string[] | undefined>(undefined);

  async function processLinks() {
    const resolvedLinks = await Promise.all(
      props.data.map(async (link) => await transformEmbedLink(link.src))
    );

    setLinks(resolvedLinks);
  }

  React.useEffect(() => {
    processLinks();
  }, []);

  if (links === undefined) {
    return <LoadingView />;
  }

  return (
    <ResponsiveMasonry
      columnsCountBreakPoints={{ 0: 1, 680: 2, 1200: 3, 1600: 4, 2000: 5 }}
    >
      <Masonry gutter="1em">
        {props.data.map((src, index) => {
          const imgSrc = links[index];
          if (imgSrc === undefined) {
            return null;
          }
          return (
            <ContentGridItem
              key={index}
              data={src}
              transformedSrc={imgSrc}
              permalinkPrefix={prefix}
            />
          );
        })}
      </Masonry>
    </ResponsiveMasonry>
  );
}

async function transformEmbedLink(link: string) {
  if (link.includes("imgur.com") && link.endsWith(".gifv")) {
    return link.replace("gifv", "mp4");
  }
  if (link.includes("imgur.com") && link.endsWith(".gif")) {
    return link.replace("gif", "mp4");
  }
  if (link.includes("gfycat.com")) {
    const parts = link.split("/");
    const idField = parts[parts.length - 1];
    const idParts = idField?.split("-");
    if (!idParts) {
      return link;
    }
    const id = idParts[0];
    const response = await runSimpleGetRequest(
      `https://api.gfycat.com/v1/gfycats/${id}`
    );
    if (response.status == 200) {
      const url: string | undefined = response.body?.gfyItem?.mobileUrl;
      if (url === undefined) {
        return link;
      } else {
        return url;
      }
    } else {
      return link;
    }
  }
  if (link.includes("redgifs.com")) {
    return link.replace("/watch/", "/ifr/");
  }
  return link;
}
