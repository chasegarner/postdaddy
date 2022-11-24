import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { ResetPasswordView } from "../LoginWithLeftBackground/ResetPasswordView";

const ResetPasswordPage = () => {
  return <ResetPasswordView />;
};

export default ResetPasswordPage;

export const Head: HeadFC = () => <SEO />;
