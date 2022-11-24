import React from "react";
import type { HeadFC } from "gatsby";
import "@fontsource/inter/variable.css";
import { SEO } from "../components/Seo";
import { ResetPasswordConfirmView } from "../LoginWithLeftBackground/ResetPasswordConfirmView";

const ConfirmResetPasswordPage = () => {
  return <ResetPasswordConfirmView />;
};

export default ConfirmResetPasswordPage;

export const Head: HeadFC = () => <SEO />;
