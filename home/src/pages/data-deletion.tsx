import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { Layout } from "../Layout";
import { Text } from "@chakra-ui/react";

const DataDeletionPage = () => {
  return (
    <Layout>
      <Text>How to delete account...</Text>
    </Layout>
  );
};

export default DataDeletionPage;

export const Head: HeadFC = () => <SEO />;
