import { Spinner } from "@chakra-ui/react";
import React from "react";
import Masonry, { ResponsiveMasonry } from "react-responsive-masonry";
import { ImageWithOverlay } from "../../../components/ImageWithOverlay";
import { TopTitleDataWithAuthor } from "../../../model/insights";
import { runSimpleGetRequest } from "../../../utils";

interface Props {
  data: TopTitleDataWithAuthor[];
}

export function ContentGallery(props: Props) {
  // const [base, sm, md] = useToken("breakpoints", ["base", "sm", "md"]);
  // console.log(`${base} ${sm} ${md}`)

  const [links, setLinks] = React.useState<(string | undefined)[] | undefined>(
    undefined
  );

  async function processLinks() {
    const resolvedLinks = await Promise.all(
      props.data
        .filter((item) => item.src !== null && isImage(item.src))
        .slice(0, 10)
        .map(async (link) => await transformEmbedLink(link.src!))
    );

    setLinks(resolvedLinks);
  }

  React.useEffect(() => {
    processLinks();
  }, []);

  if (links === undefined) {
    return <Spinner size={"xl"} />;
  }

  return (
    <ResponsiveMasonry columnsCountBreakPoints={{ 0: 1, 480: 2, 768: 3 }}>
      <Masonry gutter="1em">
        {props.data
          .filter((item, index) => item.src !== null && isImage(item.src))
          .slice(0, 10)
          .map((src, index) => {
            if (!src.src) {
              return null;
            }
            const imgSrc = links[index];
            if (imgSrc === undefined) {
              return null;
            }
            return (
              <ImageWithOverlay
                nsfw={src.nsfw}
                key={index}
                borderRadius="xl"
                src={imgSrc}
                alt={src.title}
              />
            );
          })}
      </Masonry>
    </ResponsiveMasonry>
  );
}

function isImage(link: string) {
  return (
    link.startsWith("https://i.imgur.com") ||
    link.includes("gfycat.com") ||
    link.includes("redgifs.com") ||
    link.startsWith("https://preview.redd.it") ||
    link.endsWith(".jpg") ||
    link.endsWith(".png") ||
    link.endsWith(".gif")
  );
}

async function transformEmbedLink(link: string) {
  if (link.startsWith("https://i.imgur.com") && link.endsWith(".gifv")) {
    return link.replace("gifv", "mp4");
  }
  if (link.includes("gfycat.com")) {
    const parts = link.split("/");
    const id = parts[parts.length - 1];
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
      return undefined;
    }
  }
  if (link.includes("redgifs.com")) {
    const parts = link.split("/");
    const id = parts[parts.length - 1];
    const response = await runSimpleGetRequest(
      `https://api.redgifs.com/v2/gifs/${id}`
    );
    if (response.status == 200) {
      const url: string | undefined = response.body?.gif?.urls?.sd;
      if (url === undefined) {
        return link;
      } else {
        return url;
      }
    } else {
      return undefined;
    }
  }
  return link;
}
