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

window.SERVICE_URL = "web.null";

interface Config {
  endpoint: string;
}

fetch("/config.json")
  .then((response) => {
    return response.json();
  })
  .then((data: Config) => {
    window.SERVICE_URL = data["endpoint"];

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
