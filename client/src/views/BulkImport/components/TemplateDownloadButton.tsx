import { Button, ButtonProps, Link } from "@chakra-ui/react";
import React from "react";
import { FiDownload } from "react-icons/fi";

interface Props {
  size?: ButtonProps["size"];
  colorScheme?: ButtonProps["colorScheme"];
}

export function TemplateDownloadButton(props: Props) {
  const { size, colorScheme } = props;
  return (
    <Button
      size={size ?? "sm"}
      colorScheme={colorScheme ?? "blue"}
      leftIcon={<FiDownload />}
      as={Link}
      href="/postdaddy-bulk-upload-template.csv"
      isExternal
      download
    >
      Download Template
    </Button>
  );
}
