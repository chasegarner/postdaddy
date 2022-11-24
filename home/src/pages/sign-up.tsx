import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { SignupScreen } from "../LoginWithLeftBackground/SignupScreen";

const SignUpPage = () => {
  return <SignupScreen />;
};

export default SignUpPage;

export const Head: HeadFC = () => <SEO />;
