import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { Layout } from "../Layout";
import { Text } from "@chakra-ui/react";

const TermsOfService = () => {
  return (
    <Layout>
      <Text>Terms of service tba.</Text>
    </Layout>
  );
};

export default TermsOfService;

export const Head: HeadFC = () => <SEO />;
