import * as React from "react";
import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";
import { CreatePostView } from "./views/CreateView/CreatePostView";
import { ScheduledPostView } from "./views/ScheduledPosts/ScheduledPostView";
import { reloadUserInfo, useUserInfo } from "./context/UserInfoContext";
import UserView from "./views/UserSettings/Settings";
import { EditPostView } from "./views/CreateView/EditPostView";
import { Paths } from "./routes";
import { CompletedPostView } from "./views/ScheduledPosts/CompletedPostView";
import { ConfirmEmailView } from "./views/ConfirmEmailView";
import { LoadingView } from "./views/LoadingView";
import { FailedPostsView } from "./views/ScheduledPosts/FailedPostsView";
import { NotFoundView } from "./components/NotFoundView";
import { useColorMode } from "@chakra-ui/react";
import { loadStripeContext, useStripeContext } from "./context/StripeContext";
import { HighLevelSubscriptionPaymentView } from "./views/Subscription/SubscriptionPaymentView";
import { SubredditInsightsView } from "./views/Insights/SubredditInsightsView";
import { clearAllSpoofing } from "./team";
import { BulkImportHomeView } from "./views/BulkImport/BulkImportHomeView";
import { BulkImportConfirmView } from "./views/BulkImport/BulkImportConfirmView";
import { motion } from "framer-motion";
import { CondensedSidebarLayout } from "./layout/AppLayout";
import { PostAnalyticsView } from "./views/PostAnalytics/PostAnalyticsView";
import { ContentInspirationView } from "./views/Inspiration/ContentInspirationView";
import { MyContentView } from "./views/MyContent/MyContentView";
import { AuthorizationErrorView } from "./views/Errors/AuthorizationErrorView";
import { ApiErrorType } from "./api/base";
import { ChangeSubscriptionView } from "./views/Subscription/ChangeSubscriptionView";

function createRouter(setLoggedIn: (loggedIn: boolean) => void) {
  return createBrowserRouter([
    {
      path: "/",
      element: (
        <motion.div
          key={"mainLayout"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <CondensedSidebarLayout setLoggedIn={setLoggedIn} />
        </motion.div>
      ),
      children: [
        {
          element: <Navigate to={Paths.ScheduledPosts} replace />,
          index: true,
        },
        {
          path: Paths.CreatePost,
          element: <CreatePostView />,
        },
        {
          path: Paths.EditPost,
          element: <EditPostView />,
        },
        {
          path: Paths.ScheduledPosts,
          element: <ScheduledPostView />,
        },
        {
          path: Paths.CompletedPosts,
          element: <CompletedPostView />,
        },
        {
          path: Paths.FailedPosts,
          element: <FailedPostsView />,
        },
        {
          path: Paths.ImportPosts,
          element: <BulkImportHomeView />,
        },
        {
          path: Paths.PostAnalytics,
          element: <PostAnalyticsView />,
        },
        {
          path: Paths.MyContent,
          element: <MyContentView />,
        },
        {
          path: Paths.SubredditInsights,
          element: <SubredditInsightsView />,
        },
        {
          path: Paths.Inspiration,
          element: <ContentInspirationView />,
        },
        {
          path: Paths.Settings,
          element: <Navigate to={Paths.UserPreferences} replace />,
        },
        {
          path: Paths.UserPreferences,
          element: <UserView />,
        },
        {
          path: Paths.RedditAccounts,
          element: <UserView />,
        },
        {
          path: Paths.Subscription,
          element: <UserView />,
        },
        {
          path: Paths.Privacy,
          element: <UserView />,
        },
        {
          path: "*",
          element: <NotFoundView />,
        },
      ],
    },
    {
      path: Paths.ImportPostsConfirm,
      element: (
        <motion.div
          key={"importLayout"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <BulkImportConfirmView />
        </motion.div>
      ),
    },
    {
      path: Paths.CreateNewSubscription,
      element: (
        <motion.div
          key={"importLayout"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <HighLevelSubscriptionPaymentView />
        </motion.div>
      ),
    },
    {
      path: Paths.ChangeSubscription,
      element: (
        <motion.div
          key={"importLayout"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <ChangeSubscriptionView />{" "}
        </motion.div>
      ),
    },
    {
      path: Paths.ConfirmEmail,
      element: <ConfirmEmailView />,
    },
  ]);
}

export const App = () => {
  const [loggedIn, setLoggedIn] = React.useState<boolean | undefined>(
    undefined
  );
  const [problem, setProblem] = React.useState<ApiErrorType | undefined>();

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

  const router = React.useMemo(() => createRouter(setLoggedIn), [setLoggedIn]);

  async function getContextOnInitialPageLoad() {
    const [success, response, code] = await reloadUserInfo(userInfo.dispatch);
    if (!success) {
      if (code === 403) {
        return;
      }
      clearAllSpoofing();
      const [success, response] = await reloadUserInfo(userInfo.dispatch);
      if (success) {
        setLoggedIn(true);
      } else {
        // logout();
        setProblem(response);
      }
    } else {
      setLoggedIn(true);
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

  return <RouterProvider router={router} />;
};

export default App;
