import { Button, ButtonProps, useInterval } from "@chakra-ui/react";
import axios, { AxiosError, AxiosResponse } from "axios";
import React from "react";
import { LoginErrorType, LoginStatus } from "../model";
import { getApiEndpoint } from "../utils";

type KnownServices = "google" | "facebook" | "apple";

interface InitiateSocialLoginResponse {
  uri: string;
}

interface Props
  extends Omit<
    ButtonProps,
    "isLoading" | "onClick" | "onError" | "loadingText" | "children"
  > {
  serviceName: KnownServices;
  text: string;
  onError: (errorCode: LoginStatus) => void;
}

export function SocialLoginButton(props: Props) {
  const { serviceName, text, onError, ...buttonProps } = props;
  const [loading, setLoading] = React.useState(false);

  useInterval(
    () => {
      setLoading(false);
    },
    loading ? 10_000 : null
  );

  return (
    <Button
      onClick={async () => {
        setLoading(true);
        const error = await initiateSocialLogin(serviceName, () =>
          setLoading(false)
        );
        setLoading(false);
        if (error) {
          onError(error);
        }
      }}
      isLoading={loading}
      loadingText={text}
      {...buttonProps}
    >
      {text}
    </Button>
  );
}

async function initiateSocialLogin(
  serviceName: KnownServices,
  onSuccess: () => void
) {
  const result = await makeLoginCall(serviceName);
  if (result.success) {
    onSuccess();
    window.location.href = result.uri;
    return undefined;
  } else {
    return result.errorCode;
  }
}

interface SuccessType {
  success: true;
  uri: string;
}

interface FailureType {
  success: false;
  errorCode: LoginStatus;
}

type InitiateSocialLoginResponseType = SuccessType | FailureType;

async function makeLoginCall(
  serviceName: KnownServices
): Promise<InitiateSocialLoginResponseType> {
  try {
    const response: AxiosResponse<InitiateSocialLoginResponse> =
      await axios.get(getApiEndpoint("init-social-login"), {
        params: {
          type: serviceName,
        },
      });
    return {
      success: true,
      uri: response.data.uri,
    };
  } catch (e: any) {
    const error = e as AxiosError<LoginErrorType>;
    if (error.response) {
      return {
        success: false,
        errorCode: error.response.data.error,
      };
    } else if (error.request) {
      return {
        success: false,
        errorCode: "UNKNOWN",
      };
    } else {
      return {
        success: false,
        errorCode: "UNKNOWN",
      };
    }
  }
}
