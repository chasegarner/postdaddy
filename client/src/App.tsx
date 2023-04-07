import * as React from "react";
import { Outlet } from "react-router-dom";
import {
  reloadUserInfo,
  useLoggedIn,
  useUserInfo,
} from "./context/UserInfoContext";
import { LoadingView } from "./views/LoadingView";
import { useColorMode } from "@chakra-ui/react";
import { loadStripeContext, useStripeContext } from "./context/StripeContext";
import { clearAllSpoofing } from "./team";
import { AuthorizationErrorView } from "./views/Errors/AuthorizationErrorView";
import { ApiErrorType } from "./api/base";
import { OnboardingModal } from "./views/Onboarding/OnboardingModal";
import { RedditMessageLoader } from "./components/RedditMessageLoader";
import { SubscriptionConfirmView } from "./components/SubscriptionConfirmView";
import { Crisp, ChatboxColors } from "crisp-sdk-web";

export const App = () => {
  const [problem, setProblem] = React.useState<ApiErrorType | undefined>();
  const { loggedIn } = useLoggedIn();

  const userInfo = useUserInfo();
  const stripeInfo = useStripeContext();
  const { colorMode, toggleColorMode } = useColorMode();

  function updateColorMode() {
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
      } else {
        if (colorMode !== "light") {
          toggleColorMode();
        }
      }
      localStorage.removeItem("chakra-ui-color-mode");
      return;
    }
    if (colorMode !== newMode) {
      toggleColorMode();
    }
  }

  React.useEffect(() => {
    getContextOnInitialPageLoad();
    prepareStripe();
  }, []);

  React.useEffect(() => {
    updateColorMode();
  }, [userInfo.state.context?.user.settings.color_mode]);

  React.useEffect(() => {
    if (userInfo.state.context && !userInfo.state.context.user.spoofed) {
      Crisp.setTokenId(userInfo.state.context.user.chat.token);
      Crisp.user.setEmail(
        userInfo.state.context.user.email,
        userInfo.state.context.user.chat.signature
      );
      Crisp.load();
      Crisp.setZIndex(1200);
    } else {
      Crisp.chat.hide();
    }
  }, [userInfo.state.context?.user]);

  async function getContextOnInitialPageLoad() {
    const [success, response, code] = await reloadUserInfo(userInfo.dispatch);
    if (!success) {
      if (code === 403) {
        return;
      }
      clearAllSpoofing();
      const [success, response] = await reloadUserInfo(userInfo.dispatch);
      if (!success) {
        setProblem(response);
      }
    }
  }

  async function prepareStripe() {
    loadStripeContext(stripeInfo.dispatch);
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
      <SubscriptionConfirmView />
    </>
  );
};

export default App;
