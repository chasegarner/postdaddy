import React from "react";
import {
  AuthenticationError,
  loginWithSocialAccount,
  type SocialProvider,
} from "../../scripts/auth";
import { Button, ButtonProps } from "../ui/button";

interface Props
  extends Omit<
    ButtonProps,
    "isLoading" | "onClick" | "onError" | "loadingText" | "children"
  > {
  serviceName: SocialProvider;
  text: string;
  onError: (error: AuthenticationError) => void;
}

export function SocialLoginButton(props: Props) {
  const { serviceName, text, onError, ...buttonProps } = props;
  const [loading, setLoading] = React.useState(false);

  return (
    <Button
      onClick={async () => {
        setLoading(true);
        const error = await initiateSocialLogin(serviceName);
        if (error) {
          setLoading(false);
          onError(error);
        }
      }}
      isLoading={loading}
      loadingText={"Loading..."}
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
  } else {
    return data;
  }
}
