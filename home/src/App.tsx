import { Box } from "@chakra-ui/react";
import React from "react";
import { Route, Routes } from "react-router-dom";
import Home from "./Home/Home";
import { Layout } from "./Layout";
import { LoginLayout } from "./LoginLogic";
import { SignInScreen } from "./LoginWithLeftBackground/SignInScreen";
import { SignupScreen } from "./LoginWithLeftBackground/SignupScreen";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="*" element={<Box>Not Found</Box>} />
      </Route>
      <Route path="/" element={<LoginLayout />}>
        <Route path="/sign-up" element={<SignupScreen></SignupScreen>}></Route>
        <Route path="/login" element={<SignInScreen></SignInScreen>}></Route>
      </Route>
    </Routes>
  );
}

export default App;
