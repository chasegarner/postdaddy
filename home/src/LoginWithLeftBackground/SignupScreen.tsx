import * as React from "react";
import { SignInLayout } from "./SignInLayout";
import { SignUpForm } from "./SignUpForm";

export const SignupScreen = () => (
  <SignInLayout>
    <SignUpForm />
  </SignInLayout>
);
