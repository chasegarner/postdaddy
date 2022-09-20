import React from "react";
import ReactDOM from "react-dom";
import { BrowserRouter } from "react-router-dom";
import { ChakraProvider, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import "@fontsource/inter/variable.css";
import App from "./App";

const theTheme = extendTheme(
  {
    colors: { ...theme["colors"], brand: theme["colors"].blue },
    config: {
      initialColorMode: "light",
      useSystemColorMode: true,
    },
  },
  theme
);

window.MAIN_ENDPOINT_BASE = "web.null";
window.AUTH_ENDPOINT_BASE = "web.null";
window.PAYMENT_ENDPOINT_BASE = "web.null";
window.APP_DOMAIN_NAME = "web.null";

interface Config {
  main_endpoint: string;
  auth_endpoint: string;
  payment_endpoint: string;
  domain: string;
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

    ReactDOM.render(
      <React.StrictMode>
        <BrowserRouter>
          <ChakraProvider theme={theTheme}>
            <App />
          </ChakraProvider>
        </BrowserRouter>
      </React.StrictMode>,
      document.querySelector("#root")
    );
  });
