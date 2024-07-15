import * as React from "react";
import { Outlet } from "react-router-dom";
import {
  useApplicationData,
  useLoggedIn,
  useReloadApplicationState,
} from "./context/ApplicationStateContext";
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

  const reloadApplicationState = useReloadApplicationState();

  React.useEffect(() => {
    fetchInitialApplicationState();
  }, []);

  async function fetchInitialApplicationState() {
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

  return <InnerApp />;
}

function InnerApp() {
  const { user, flags } = useApplicationData();
  const { colorMode, toggleColorMode } = useColorMode();
  const queryClient = useQueryClient();

  const updateColorMode = React.useCallback(() => {
    const newMode = user.settings.color_mode;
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
  }, [colorMode, toggleColorMode, user.settings.color_mode]);

  const handleColorSchemeChange = React.useCallback(
    (_e: MediaQueryListEvent) => {
      updateColorMode();
    },
    [updateColorMode],
  );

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
  }, [user.settings.color_mode]);

  React.useEffect(() => {
    if (!user.spoofed) {
      Crisp.setTokenId(user.chat.token);
      Crisp.user.setEmail(user.email, user.chat.signature);
      Crisp.load();
      Crisp.setZIndex(1300);
    } else {
      Crisp.chat.hide();
    }
  }, [user]);

  React.useEffect(() => {
    queryClient.resetQueries();
  }, [user.spoofed]);

  return (
    <>
      {flags?.includes("onboarding") && <OnboardingModal />}
      <Outlet />
      <RedditMessageLoader />
      <SubscriptionConfettiView />
    </>
  );
}

export default App;
