import React from "react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Stack } from "./ui/Stack";
import { Label } from "./ui/label";
import { Paths } from "@/lib/paths";
import { Alert } from "./controls/Alert";
import {
  type AuthenticationError,
  changePassword,
  loginFailedMessagesEnUs,
} from "@/scripts/auth";

export function ResetPasswordConfirmView() {
  const [loading, setLoading] = React.useState(false);

  const [newPassword, setNewPassword] = React.useState("");
  const [newPasswordRepeated, setNewPasswordRepeated] = React.useState("");
  const [newPasswordTouched, setNewPasswordTouched] = React.useState(false);
  const [newPasswordRepeatedTouched, setNewPasswordRepeatedTouched] =
    React.useState(false);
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

  function evaluateForm() {
    if (newPasswordTouched && newPassword.length < 8) {
      if (newPassword.length === 0) {
        return [false, "Password is required."];
      }
      return [false, "Password must be at least 8 characters long."];
    } else if (
      newPasswordRepeatedTouched &&
      newPassword !== newPasswordRepeated
    ) {
      return [false, "Passwords don't match."];
    } else if (newPassword !== newPasswordRepeated) {
      return [false, undefined];
    }

    if (newPassword.length === 0 && newPasswordRepeated.length === 0) {
      return [false, undefined];
    }

    return [true, undefined];
  }

  const [valid, passwordFormErrorMessage] = evaluateForm();
  const dirty = newPasswordTouched || newPasswordRepeatedTouched;

  const resetPasswordEvent = async () => {
    const code = new URLSearchParams(location.search).get("code");
    if (code === null) {
      return;
    }
    setLoading(true);
    const [success, response] = await changePassword(code, newPassword);
    if (success) {
      window.location.href = `${Paths.LogIn}?reset=completed`;
    } else {
      setResetPasswordErrorMessage(response);
    }
    setLoading(false);
  };

  return (
    <Stack className="flex-grow" spacing={8}>
      <Stack spacing={3}>
        <h1 className="font-serif text-3xl font-semibold antialiased">
          Set New Password
        </h1>
        <p className="pr-2 text-slate-500">
          Update your PostDaddy password. Must be at least 8 characters long.
        </p>
        {resetPasswordErrorMessage && (
          <Alert>{resetPasswordErrorMessage}</Alert>
        )}
      </Stack>
      <div
        className="mb-6 grid items-center gap-x-10 gap-y-2"
        style={{ gridTemplateColumns: "1ft 4fr" }}
      >
        <div>
          <Label htmlFor="new-password">New Password</Label>
        </div>
        <div>
          <Input
            disabled={loading}
            id="new-password"
            name="new-password"
            onBlur={() => setNewPasswordTouched(true)}
            onChange={(f) => setNewPassword(f.target.value)}
            type="password"
            value={newPassword}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                resetPasswordEvent();
              }
            }}
          />
        </div>
        <div>
          <Label htmlFor="confirm-password">Confirm Password</Label>
        </div>
        <div>
          <Input
            disabled={loading}
            id="confirm-password"
            name="confirm-password"
            onBlur={() => setNewPasswordRepeatedTouched(true)}
            onChange={(f) => setNewPasswordRepeated(f.target.value)}
            type="password"
            value={newPasswordRepeated}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                resetPasswordEvent();
              }
            }}
          />
        </div>
      </div>
      <Button
        disabled={!dirty || !valid}
        isLoading={loading}
        loadingText="Resetting password..."
        onClick={resetPasswordEvent}
      >
        Reset Password
      </Button>
      <p className="mt-2 text-xs text-red-400">{passwordFormErrorMessage}</p>
    </Stack>
  );
}
