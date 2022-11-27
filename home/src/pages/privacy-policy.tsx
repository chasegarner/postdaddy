import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { Layout } from "../Layout";
import { Text } from "@chakra-ui/react";

const PrivacyPolicy = () => {
  return (
    <Layout>
      <Text>Privacy Policy tba.</Text>
    </Layout>
  );
};

export default PrivacyPolicy;

export const Head: HeadFC = () => <SEO />;
