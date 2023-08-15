import React from "react";
import { createRoot } from "react-dom/client";
// import reportWebVitals from "./reportWebVitals";
import { RouterProvider } from "react-router-dom";
import { AwsRum, AwsRumConfig } from "aws-rum-web";
import { router } from "./router";

window.APP_NAME = "PostDaddy";
window.MAIN_ENDPOINT_BASE = "web.null";
window.AUTH_ENDPOINT_BASE = "web.null";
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
  domain: string;
  stripe_publishable_key: string;
  rum: RumConfig;
}

async function loadApplication() {
  const response = await fetch("/config.json");
  const data: Config = await response.json();

  window.MAIN_ENDPOINT_BASE = data["main_endpoint"];
  window.AUTH_ENDPOINT_BASE = data["auth_endpoint"];
  window.APP_DOMAIN_NAME = data["domain"];
  window.STRIPE_PUBLISHABLE_KEY = data["stripe_publishable_key"];

  const rum = data.rum;

  if (rum.enabled) {
    createRum(
      rum.config.applicationId,
      rum.config.applicationVersion,
      rum.config.applicationRegion,
      rum.config.innerConfig,
    );
  }

  const container = document.querySelector("#root")!;
  const root = createRoot(container);
  root.render(
    // <React.StrictMode>
    <RouterProvider router={router} />,
    // </React.StrictMode>
  );
}

function createRum(
  applicationId: string,
  applicationVersion: string,
  applicationRegion: string,
  config: AwsRumConfig,
) {
  try {
    const awsRum: AwsRum = new AwsRum(
      applicationId,
      applicationVersion,
      applicationRegion,
      config,
    );
  } catch (error) {
    // eslint-disable-next-line no-console -- Allow RUM to forward this message
    console.error(error);
  }
}

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
// reportWebVitals();

await loadApplication();
