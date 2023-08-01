import {
  AuthenticationError,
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

export const SignUpForm = () => {
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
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

    const [success, response] = await createUser(email, password);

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
    <Stack spacing={8} className="min-h-[80%] justify-center">
      <Stack spacing={3}>
        <h1 className="font-serif text-3xl font-semibold antialiased">
          {"Sign up"}
        </h1>
        <HStack spacing="2">
          <p className="pr-2 text-slate-500">Already have an account?</p>
          <a className={buttonVariants({ variant: "link" })} href={Paths.LogIn}>
            {"Log in"}
          </a>
        </HStack>
      </Stack>
      <Stack spacing={5}>
        {loginErrorMessage && <Alert>{loginErrorMessage}</Alert>}
        <Stack spacing={2}>
          <Label htmlFor="email">{"Email"}</Label>
          <Input
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck="false"
            disabled={signUpLoading}
            id="email"
            name="email"
            value={email}
            onChange={(f) => changeEmail(f.target.value)}
            placeholder="Enter your email"
            type="email"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signUpEvent();
              }
            }}
          />
        </Stack>
        <Stack spacing={2}>
          <Label htmlFor="password">{"Password"}</Label>
          <Input
            id="password"
            name="password"
            type="password"
            value={password}
            disabled={signUpLoading}
            onChange={(f) => changePassword(f.target.value)}
            placeholder="8 characters or more"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signUpEvent();
              }
            }}
          />
        </Stack>
      </Stack>
      <Button
        loadingText="Signing up..."
        isLoading={signUpLoading}
        onClick={signUpEvent}
        size="lg"
      >
        Sign up
      </Button>
      <CompoundDivider text="or" />
      <Stack spacing={4}>
        <SocialLoginButton
          variant={"outline"}
          leftIcon={<GoogleIcon />}
          size="lg"
          serviceName="google"
          text="Sign in with Google"
          onError={(error) => setLoginErrorMessage(error)}
        />
        <SocialLoginButton
          variant={"outline"}
          leftIcon={<FaFacebook fill="#1877F2" />}
          size="lg"
          serviceName="facebook"
          text="Sign in with Facebook"
          onError={(error) => setLoginErrorMessage(error)}
        />
      </Stack>
    </Stack>
  );
};
