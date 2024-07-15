import * as React from "react";
import { Outlet } from "react-router-dom";
import {
  useLoggedIn,
  useReloadApplicationState,
  useUserInfo,
} from "./context/UserInfoContext";
import { LoadingView } from "./views/LoadingView";
import { useColorMode } from "@chakra-ui/react";
import { clearAllSpoofing } from "./team";
import { AuthorizationErrorView } from "./views/Errors/AuthorizationErrorView";
import { GeneralApiErrorType } from "./api/base";
import { OnboardingModal } from "./views/Onboarding/OnboardingModal";
import { RedditMessageLoader } from "./components/RedditMessageLoader";
import { SubscriptionConfettiView } from "./components/SubscriptionConfettiView";
import { Crisp } from "crisp-sdk-web";
import { useQueryClient } from "@tanstack/react-query";

export function App() {
  const [problem, setProblem] = React.useState<
    GeneralApiErrorType | undefined
  >();
  const { loggedIn } = useLoggedIn();

  const userInfo = useUserInfo();
  const reloadApplicationState = useReloadApplicationState();
  const { colorMode, toggleColorMode } = useColorMode();
  const queryClient = useQueryClient();

  const updateColorMode = React.useCallback(() => {
    const newMode = userInfo.state.context?.user.settings.color_mode;
    if (newMode === undefined) {
      return;
    }
    if (newMode === "system") {
      if (
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      ) {
        if (colorMode !== "dark") {
          toggleColorMode();
        }
      } else if (colorMode !== "light") {
        toggleColorMode();
      }
      localStorage.removeItem("chakra-ui-color-mode");
      return;
    }
    if (colorMode !== newMode) {
      toggleColorMode();
    }
  }, [
    colorMode,
    toggleColorMode,
    userInfo.state.context?.user.settings.color_mode,
  ]);

  const handleColorSchemeChange = React.useCallback(
    (_e: MediaQueryListEvent) => {
      updateColorMode();
    },
    [updateColorMode],
  );

  React.useEffect(() => {
    getContextOnInitialPageLoad();
  }, []);

  React.useEffect(() => {
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", handleColorSchemeChange);
    return () =>
      window
        .matchMedia("(prefers-color-scheme: dark)")
        .removeEventListener("change", handleColorSchemeChange);
  }, [handleColorSchemeChange]);

  React.useEffect(() => {
    updateColorMode();
  }, [userInfo.state.context?.user.settings.color_mode]);

  React.useEffect(() => {
    if (userInfo.state.context && !userInfo.state.context.user.spoofed) {
      Crisp.setTokenId(userInfo.state.context.user.chat.token);
      Crisp.user.setEmail(
        userInfo.state.context.user.email,
        userInfo.state.context.user.chat.signature,
      );
      Crisp.load();
      Crisp.setZIndex(1300);
    } else {
      Crisp.chat.hide();
    }
  }, [userInfo.state.context?.user]);

  React.useEffect(() => {
    if (!userInfo.state.context) {
      return;
    }
    queryClient.resetQueries();
  }, [userInfo.state.context?.user.spoofed]);

  async function getContextOnInitialPageLoad() {
    const [success, _response, code] = await reloadApplicationState();
    if (!success) {
      if (code === 403) {
        return;
      }
      clearAllSpoofing();
      const [success, response] = await reloadApplicationState();
      if (!success) {
        setProblem(response);
      }
    }
  }

  if (problem) {
    return <AuthorizationErrorView problem={problem} />;
  }

  if (!loggedIn) {
    return <LoadingView />;
  }

  return (
    <>
      {userInfo.state.context?.flags?.includes("onboarding") && (
        <OnboardingModal />
      )}
      <Outlet />
      <RedditMessageLoader />
      <SubscriptionConfettiView />
    </>
  );
}

export default App;
