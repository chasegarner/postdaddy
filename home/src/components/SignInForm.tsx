import * as React from "react";
import { FaFacebook } from "@react-icons/all-files/fa/FaFacebook";
import { Stack } from "./ui/Stack";
import { Alert } from "./controls/Alert";
import {
  AuthenticationError,
  login,
  loginFailedMessagesEnUs,
} from "../scripts/auth";
import { SocialLoginButton } from "./controls/SocialLoginButton";
import { HStack } from "./controls/HStack";
import { CompoundDivider } from "./ui/CompoundDivider";
import { Button, buttonVariants } from "./ui/button";
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import { GoogleIcon } from "./GoogleIcon";
import { Paths } from "@/lib/paths";
import { useToast } from "./ui/use-toast";
import {
  redirectToMainApp,
  storeCredentialsIfLocalhost,
} from "@/scripts/redirect";

export const SignInForm = () => {
  const [email, changeEmail] = React.useState("");
  const [password, changePassword] = React.useState("");
  const [signUpLoading, setSignUpLoading] = React.useState(false);
  const [loginSuccess, setLoginSuccess] = React.useState(false);
  const [loginErrorMessage, _setLoginErrorMessage] = React.useState<
    string | undefined
  >();
  const { toast } = useToast();

  React.useEffect(() => {
    _setLoginErrorMessage(getQueryParam("message"));
    const email = getQueryParam("reset-email");
    if (email) {
      toast({
        title: "Reset email sent",
        description: `Sent password reset email to ${email}!`,
        duration: 10000,
      });
    }
    const resetComplete = getQueryParam("reset");
    if (resetComplete) {
      toast({
        title: "Password updated",
        description: `Your password was reset. Please log in with your new password.`,
        duration: 10000,
      });
    }
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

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

  const signInEvent = async () => {
    setLoginErrorMessage(undefined);
    setSignUpLoading(true);

    const [success, response] = await login(email, password);

    if (success) {
      setSignUpLoading(false);
      setLoginSuccess(true);
      storeCredentialsIfLocalhost(response);
      redirectToMainApp();
    } else {
      setSignUpLoading(false);
      setLoginErrorMessage(response);
    }
  };

  if (loginSuccess) {
    return null;
    // return <LoadingView />;
  }

  return (
    <Stack spacing={8} className="min-h-[80%] justify-center">
      <h1 className="font-serif text-3xl font-semibold antialiased">Sign in</h1>
      {loginErrorMessage && <Alert>{loginErrorMessage}</Alert>}
      <Stack spacing={5}>
        <Stack spacing={2}>
          <Label htmlFor="email">{"Email Address"}</Label>
          <Input
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck="false"
            disabled={signUpLoading}
            id="email"
            name="email"
            value={email}
            // size="lg"
            onChange={(f) => changeEmail(f.target.value)}
            placeholder="Enter your email"
            type="email"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signInEvent();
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
            placeholder="Enter your password"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signInEvent();
              }
            }}
          />
        </Stack>
      </Stack>
      <Stack spacing={4}>
        <Button
          loadingText="Signing in..."
          isLoading={signUpLoading}
          onClick={() => signInEvent()}
          size="lg"
        >
          Sign in
        </Button>
        <HStack justify="space-between">
          <a
            className={buttonVariants({
              size: "sm",
              variant: "link",
            })}
            href={Paths.SignUp}
          >
            {"Create an account"}
          </a>
          <a
            className={buttonVariants({
              size: "sm",
              variant: "link",
            })}
            href={Paths.ResetPassword}
          >
            {"Forgot password"}
          </a>
        </HStack>
      </Stack>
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

function getQueryParam(paramName: string) {
  const param = new URLSearchParams(location.search).get(paramName);
  return param === null ? undefined : param;
}
