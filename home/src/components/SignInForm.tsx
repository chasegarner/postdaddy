import * as React from "react";
import { FaFacebook } from "@react-icons/all-files/fa/FaFacebook";
import { Stack } from "./ui/Stack";
import { Alert } from "./controls/Alert";
import {
  type AuthenticationError,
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

export function SignInForm() {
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
        description:
          "Your password was reset. Please log in with your new password.",
        duration: 10000,
      });
    }
    window.history.replaceState(null, "", window.location.pathname);
  }, [toast]);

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
    <Stack className="min-h-[80%] justify-center" spacing={8}>
      <h1 className="font-serif text-3xl font-semibold antialiased">Sign in</h1>
      {loginErrorMessage && <Alert>{loginErrorMessage}</Alert>}
      <Stack spacing={5}>
        <Stack spacing={2}>
          <Label htmlFor="email">Email Address</Label>
          <Input
            autoCapitalize="off"
            autoCorrect="off"
            disabled={signUpLoading}
            id="email"
            name="email"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signInEvent();
              }
            }}
            placeholder="Enter your email"
            spellCheck="false"
            type="email"
            value={email}
            // size="lg"
            onChange={(f) => changeEmail(f.target.value)}
          />
        </Stack>
        <Stack spacing={2}>
          <Label htmlFor="password">Password</Label>
          <Input
            disabled={signUpLoading}
            id="password"
            name="password"
            onChange={(f) => changePassword(f.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                signInEvent();
              }
            }}
            placeholder="Enter your password"
            type="password"
            value={password}
          />
        </Stack>
      </Stack>
      <Stack spacing={4}>
        <Button
          isLoading={signUpLoading}
          loadingText="Signing in..."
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
            Create an account
          </a>
          <a
            className={buttonVariants({
              size: "sm",
              variant: "link",
            })}
            href={Paths.ResetPassword}
          >
            Forgot password
          </a>
        </HStack>
      </Stack>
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

function getQueryParam(paramName: string) {
  const param = new URLSearchParams(location.search).get(paramName);
  return param === null ? undefined : param;
}
