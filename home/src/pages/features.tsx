import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { Layout } from "../Layout";
import { Text } from "@chakra-ui/react";

const FeaturesPage = () => {
  return (
    <Layout>
      <Text>Features</Text>
    </Layout>
  );
};

export default FeaturesPage;

export const Head: HeadFC = () => <SEO />;
