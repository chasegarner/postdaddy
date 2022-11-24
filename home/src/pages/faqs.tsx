import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { Layout } from "../Layout";
import { Text } from "@chakra-ui/react";

const FaqsPage = () => {
  return (
    <Layout>
      <Text>FAQs</Text>
    </Layout>
  );
};

export default FaqsPage;

export const Head: HeadFC = () => <SEO />;
