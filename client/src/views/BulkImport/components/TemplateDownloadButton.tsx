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
      as={Link}
      colorScheme={colorScheme ?? "blue"}
      download
      href="/postdaddy-bulk-upload-template.csv"
      isExternal
      leftIcon={<FiDownload />}
      size={size ?? "sm"}
    >
      Download Template
    </Button>
  );
}
