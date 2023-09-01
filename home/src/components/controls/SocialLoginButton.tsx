import React from "react";
import {
  type AuthenticationError,
  type SocialProvider,
  loginWithSocialAccount,
} from "../../scripts/auth";
import { Button, type ButtonProps } from "../ui/button";

interface Props
  extends Omit<
    ButtonProps,
    "isLoading" | "onClick" | "onError" | "loadingText" | "children"
  > {
  readonly serviceName: SocialProvider;
  readonly text: string;
  readonly onError: (error: AuthenticationError) => void;
}

export function SocialLoginButton(props: Props) {
  const { serviceName, text, onError, ...buttonProps } = props;
  const [loading, setLoading] = React.useState(false);

  return (
    <Button
      isLoading={loading}
      loadingText="Loading..."
      onClick={async () => {
        setLoading(true);
        const error = await initiateSocialLogin(serviceName);
        if (error) {
          setLoading(false);
          onError(error);
        }
      }}
      {...buttonProps}
    >
      {text}
    </Button>
  );
}

async function initiateSocialLogin(serviceName: SocialProvider) {
  const [success, data] = await loginWithSocialAccount(serviceName);
  if (success) {
    window.location.href = data;
    return undefined;
  }
  return data;
}
