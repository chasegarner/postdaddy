import * as React from "react";
import { SignInForm } from "./SignInForm";
import { SignInLayout } from "./SignInLayout";

interface Props {
  children: React.ReactNode;
}

export function SignInScreen() {
  return (
    <SignInLayout>
      <SignInForm
        px={{ base: "4", md: "8" }}
        py={{ base: "12", md: "48" }}
        width="full"
        maxW="md"
      />
    </SignInLayout>
  );
}
