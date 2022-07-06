import React from "react";
import ReactDOM from "react-dom";
import App from "./App";
// import reportWebVitals from "./reportWebVitals";
import { BrowserRouter } from "react-router-dom";
import { ChakraProvider, ColorModeScript, extendTheme } from "@chakra-ui/react";
import { theme } from "@chakra-ui/pro-theme";
import { UserInfoProvider } from "./context/UserInfoContext";

const storedColorMode = localStorage.getItem("chakra-ui-color-mode") as any;

const theTheme = extendTheme(
  {
    colors: { ...theme["colors"], brand: theme["colors"].blue },
    config: {
      initialColorMode: storedColorMode ?? "system",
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
            <UserInfoProvider>
              <ColorModeScript initialColorMode={storedColorMode ?? "system"} />
              <App />
            </UserInfoProvider>
          </ChakraProvider>
        </BrowserRouter>
      </React.StrictMode>,
      document.querySelector("#root")
    );
  });

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
//reportWebVitals();
