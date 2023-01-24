import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
// import reportWebVitals from "./reportWebVitals";
import { BrowserRouter } from "react-router-dom";
import { ChakraProvider, ColorModeScript, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import { UserInfoProvider } from "./context/UserInfoContext";
import { StripeProvider } from "./context/StripeContext";
import { ActionStackProvider } from "./utilities/ActionStack/action-stack.provider";
import { buttonTheme } from "./styles/button";
import { ErrorBoundary } from "./ErrorBoundary";
import { ApplicationErrorView } from "./views/Errors/ApplicationErrorView";
import { AnimatePresence } from "framer-motion";
import { AwsRum, AwsRumConfig } from "aws-rum-web";

const storedColorMode = localStorage.getItem("chakra-ui-color-mode") as any;

const theTheme = extendTheme(
  {
    colors: { ...theme["colors"], brand: theme["colors"].blue },
    config: {
      initialColorMode: storedColorMode ?? "system",
    },
    components: { Button: buttonTheme },
  },
  theme
);

window.APP_NAME = "PostDaddy";
window.MAIN_ENDPOINT_BASE = "web.null";
window.AUTH_ENDPOINT_BASE = "web.null";
window.PAYMENT_ENDPOINT_BASE = "web.null";
window.APP_DOMAIN_NAME = "web.null";
window.STRIPE_PUBLISHABLE_KEY = null;

interface EnabledRumConfig {
  enabled: true;
  config: {
    applicationId: string;
    applicationVersion: string;
    applicationRegion: string;
    innerConfig: AwsRumConfig;
  };
}

interface DisabledRumConfig {
  enabled: false;
}

type RumConfig = EnabledRumConfig | DisabledRumConfig;

interface Config {
  main_endpoint: string;
  auth_endpoint: string;
  payment_endpoint: string;
  domain: string;
  stripe_publishable_key: string;
  rum: RumConfig;
}

fetch("/config.json")
  .then((response) => {
    return response.json();
  })
  .then((data: Config) => {
    window.MAIN_ENDPOINT_BASE = data["main_endpoint"];
    window.AUTH_ENDPOINT_BASE = data["auth_endpoint"];
    window.PAYMENT_ENDPOINT_BASE = data["payment_endpoint"];
    window.APP_DOMAIN_NAME = data["domain"];
    window.STRIPE_PUBLISHABLE_KEY = data["stripe_publishable_key"];

    const rum = data.rum;

    if (rum.enabled) {
      createRum(
        rum.config.applicationId,
        rum.config.applicationVersion,
        rum.config.applicationRegion,
        rum.config.innerConfig
      );
    }

    const container = document.querySelector("#root")!;
    const root = createRoot(container);
    root.render(
      // <React.StrictMode>
      <ChakraProvider theme={theTheme}>
        <BrowserRouter>
          <ErrorBoundary fallback={<ApplicationErrorView />}>
            <UserInfoProvider>
              <StripeProvider>
                <ActionStackProvider>
                  <ColorModeScript
                    initialColorMode={storedColorMode ?? "system"}
                  />
                  <AnimatePresence mode="wait">
                    <App />
                  </AnimatePresence>
                </ActionStackProvider>
              </StripeProvider>
            </UserInfoProvider>
          </ErrorBoundary>
        </BrowserRouter>
      </ChakraProvider>
      // </React.StrictMode>
    );
  });

function createRum(
  applicationId: string,
  applicationVersion: string,
  applicationRegion: string,
  config: AwsRumConfig
) {
  try {
    const awsRum: AwsRum = new AwsRum(
      applicationId,
      applicationVersion,
      applicationRegion,
      config
    );
  } catch (error) {
    console.error(error);
  }
}

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
//reportWebVitals();
