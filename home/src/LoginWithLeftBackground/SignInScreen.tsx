import * as React from "react";
import { SignInForm } from "./SignInForm";
import { SignInLayout } from "./SignInLayout";

export function SignInScreen() {
  return (
    <SignInLayout>
      <SignInForm />
    </SignInLayout>
  );
}
