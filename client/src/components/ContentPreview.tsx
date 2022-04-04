import { Img } from "@chakra-ui/react";
import React from "react";
import { FiFileText, FiLink } from "react-icons/fi";

export enum ContentType {
  Image,
  Text,
  Link,
}

interface Props {
  initialContentType: ContentType;
  content: string;
}

export function ContentPreview(props: Props) {
  // If is a link, try to generate a preview, display tooltip with larger version
  // If is text, generate a tooltip with a preview
  // If is a link with no preview, display the link icon

  const [contentType, setContentType] = React.useState<ContentType>(
    props.initialContentType
  );

  switch (contentType) {
    case ContentType.Link:
      return <FiLink size={40}></FiLink>;
    case ContentType.Image:
      return (
        <Img
          objectFit="cover"
          htmlWidth="160px"
          htmlHeight="160px"
          w="10"
          h="10"
          src={props.content}
          alt=""
          onError={(self) => setContentType(ContentType.Link)}
        />
      );
    case ContentType.Text:
      return <FiFileText size={40}></FiFileText>;
  }
}
