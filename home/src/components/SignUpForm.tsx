import {
  type AuthenticationError,
  createUser,
  loginFailedMessagesEnUs,
} from "@/scripts/auth";
import React from "react";
import { Stack } from "./ui/Stack";
import { HStack } from "./controls/HStack";
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import { Button, buttonVariants } from "./ui/button";
import { CompoundDivider } from "./ui/CompoundDivider";
import { SocialLoginButton } from "./controls/SocialLoginButton";
import { FaFacebook } from "@react-icons/all-files/fa/FaFacebook";
import { Alert } from "./controls/Alert";
import { GoogleIcon } from "./GoogleIcon";
import { Paths } from "@/lib/paths";
import {
  redirectToMainApp,
  storeCredentialsIfLocalhost,
} from "@/scripts/redirect";
import { Checkbox } from "./ui/checkbox";

export function SignUpForm() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [optInToMarketing, setOptInToMarketing] = React.useState(true);
  const [signUpLoading, setSignUpLoading] = React.useState(false);
  const [loginSuccess, setLoginSuccess] = React.useState(false);
  const [loginErrorMessage, _setLoginErrorMessage] = React.useState<
    string | undefined
  >();

  function setLoginErrorMessage(error: AuthenticationError | undefined) {
    if (error === undefined) {
      _setLoginErrorMessage(undefined);
    } else {
      _setLoginErrorMessage(
        error.type === "code"
          ? loginFailedMessagesEnUs[error.error]
          : error.error,
      );
    }
  }

  const signUpEvent = async () => {
    setLoginErrorMessage(undefined);
    setSignUpLoading(true);

    const [success, response] = await createUser(
      email,
      password,
      optInToMarketing,
    );

    if (success) {
      setLoginSuccess(true);
      storeCredentialsIfLocalhost(response);
      redirectToMainApp();
    } else {
      setSignUpLoading(false);
      setLoginErrorMessage(response);
    }
  };

  if (loginSuccess) {
    // return <LoadingView />;
    return null;
  }

  return (
    <Stack className="flex-grow" spacing={8}>
      <Stack spacing={3}>
        <h1 className="font-serif text-3xl font-semibold antialiased">
          Sign up
        </h1>
        <HStack spacing="2">
          <p className="pr-2 text-slate-500">Already have an account?</p>
          <a className={buttonVariants({ variant: "link" })} href={Paths.LogIn}>
            Log in
          </a>
        </HStack>
      </Stack>
      <Stack spacing={5}>
        {loginErrorMessage && <Alert>{loginErrorMessage}</Alert>}
        <Stack spacing={2}>
          <Label htmlFor="email">Email</Label>
          <Input
            autoCapitalize="off"
            autoCorrect="off"
            disabled={signUpLoading}
            id="email"
            name="email"
            onChange={(f) => setEmail(f.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signUpEvent();
              }
            }}
            placeholder="Enter your email"
            spellCheck="false"
            type="email"
            value={email}
          />
        </Stack>
        <Stack spacing={2}>
          <Label htmlFor="password">Password</Label>
          <Input
            disabled={signUpLoading}
            id="password"
            name="password"
            onChange={(f) => setPassword(f.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signUpEvent();
              }
            }}
            placeholder="8 characters or more"
            type="password"
            value={password}
          />
        </Stack>
        <div className="flex items-center space-x-3 md:space-x-2">
          <Checkbox
            disabled={signUpLoading}
            id="marketing"
            name="marketing"
            checked={optInToMarketing}
            onClick={() => setOptInToMarketing(!optInToMarketing)}
          />
          <label
            htmlFor="marketing"
            className="leading-relexed text-sm font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
          >
            Sign up for product updates and exclusive offers
          </label>
        </div>
      </Stack>
      <Button
        isLoading={signUpLoading}
        loadingText="Signing up..."
        onClick={signUpEvent}
        size="lg"
      >
        Sign up
      </Button>
      <CompoundDivider text="or" />
      <Stack spacing={4}>
        <SocialLoginButton
          leftIcon={<GoogleIcon />}
          onError={(error) => setLoginErrorMessage(error)}
          serviceName="google"
          size="lg"
          text="Sign in with Google"
          variant="outline"
        />
        <SocialLoginButton
          leftIcon={<FaFacebook fill="#1877F2" />}
          onError={(error) => setLoginErrorMessage(error)}
          serviceName="facebook"
          size="lg"
          text="Sign in with Facebook"
          variant="outline"
        />
      </Stack>
    </Stack>
  );
}
