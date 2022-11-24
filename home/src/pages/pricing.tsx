import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { Layout } from "../Layout";
import { Text } from "@chakra-ui/react";

const PricingPage = () => {
  return (
    <Layout>
      <Text>Pricing</Text>
    </Layout>
  );
};

export default PricingPage;

export const Head: HeadFC = () => <SEO />;
