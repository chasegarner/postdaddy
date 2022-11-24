import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { SignInScreen } from "../LoginWithLeftBackground/SignInScreen";

const LoginPage = () => {
  return <SignInScreen />;
};

export default LoginPage;

export const Head: HeadFC = () => <SEO />;
