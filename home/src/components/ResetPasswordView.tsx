import {
  type AuthenticationError,
  loginFailedMessagesEnUs,
  sendPasswordResetEmail,
} from "@/scripts/auth";
import React from "react";
import { Stack } from "./ui/Stack";
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import { Button, buttonVariants } from "./ui/button";
import { Paths } from "@/lib/paths";
import { Alert } from "./controls/Alert";

export function ResetPasswordView() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [resetPasswordErrorMessage, _setResetPasswordErrorMessage] =
    React.useState<string | undefined>();

  function setResetPasswordErrorMessage(
    error: AuthenticationError | undefined,
  ) {
    if (error === undefined) {
      _setResetPasswordErrorMessage(undefined);
    } else {
      _setResetPasswordErrorMessage(
        error.type === "code"
          ? loginFailedMessagesEnUs[error.error]
          : error.error,
      );
    }
  }

  async function submit() {
    setLoading(true);
    const [success, response] = await sendPasswordResetEmail(email);
    if (success) {
      window.location.href = `${Paths.LogIn}?reset-email=${email}`;
    } else {
      setResetPasswordErrorMessage(response);
    }
    setLoading(false);
  }

  return (
    <Stack className="min-h-[80%] justify-center" spacing={8}>
      <Stack spacing={3}>
        <h1 className="font-serif text-3xl font-semibold antialiased">
          Reset Password
        </h1>
        <p className="text-slate-500">
          Forgot your password? We'll send you a link to reset it.
        </p>
        {resetPasswordErrorMessage && (
          <Alert>{resetPasswordErrorMessage}</Alert>
        )}
      </Stack>
      <Stack spacing={5}>
        <Stack spacing={2}>
          <Label htmlFor="email">Email Address</Label>
          <Input
            autoCapitalize="off"
            autoCorrect="off"
            id="email"
            onChange={(f) => setEmail(f.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                submit();
              }
            }}
            placeholder="Enter your email"
            spellCheck="false"
            type="email"
            value={email}
          />
        </Stack>
        <Stack spacing={4}>
          <Button
            disabled={email.trim() === ""}
            isLoading={loading}
            loadingText="Sending email..."
            onClick={submit}
            size="lg"
          >
            Send Password Reset Email
          </Button>
          <a
            className={buttonVariants({
              variant: "link",
              size: "sm",
            })}
            href={Paths.LogIn}
          >
            Return to sign in
          </a>
        </Stack>
      </Stack>
    </Stack>
  );
}
