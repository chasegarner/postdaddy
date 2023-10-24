import React from "react";
import { theme } from "@chakra-ui/pro-theme";
import { createBrowserRouter, Navigate, useLocation } from "react-router-dom";
import { CreatePostView } from "./views/CreateView/CreatePostView";
import { ScheduledPostView } from "./views/ScheduledPosts/ScheduledPostView";
import UserView from "./views/UserSettings/Settings";
import { EditPostView } from "./views/CreateView/EditPostView";
import { Paths } from "./routes";
import { CompletedPostView } from "./views/ScheduledPosts/CompletedPostView";
import { ConfirmEmailView } from "./views/ConfirmEmailView";
import { FailedPostsView } from "./views/ScheduledPosts/FailedPostsView";
import { NotFoundView } from "./components/NotFoundView";
import { HighLevelSubscriptionPaymentView } from "./views/Subscription/SubscriptionPaymentView";
import { SubredditInsightsView } from "./views/Insights/SubredditInsightsView";
import { BulkImportHomeView } from "./views/BulkImport/BulkImportHomeView";
import { BulkImportConfirmView } from "./views/BulkImport/BulkImportConfirmView";
import { AnimatePresence, motion } from "framer-motion";
import { CondensedSidebarLayout } from "./layout/AppLayout";
import { PostAnalyticsView } from "./views/PostAnalytics/PostAnalyticsView";
import { ContentInspirationView } from "./views/Inspiration/ContentInspirationView";
import { MyContentView } from "./views/MyContent/MyContentView";
import { ChangeSubscriptionView } from "./views/Subscription/ChangeSubscriptionView";
import {
  ChakraProvider,
  ColorModeScript,
  extendTheme,
  StyleFunctionProps,
} from "@chakra-ui/react";
import { ErrorBoundary } from "./ErrorBoundary";
import { ApplicationErrorView } from "./views/Errors/ApplicationErrorView";
import { UserInfoProvider } from "./context/UserInfoContext";
import { StripeProvider } from "./context/StripeContext";
import { ActionStackProvider } from "./utilities/ActionStack/action-stack.provider";
import { buttonTheme } from "./styles/button";
import App from "./App";
import "@fontsource-variable/georama";
import "@fontsource-variable/inter";
import { Crisp } from "crisp-sdk-web";
import { ConfirmSubscriptionView } from "./views/Subscription/ConfirmSubscriptionView";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminView } from "./views/AdminPortal/AdminView";
import { correctedZIndexPopover } from "./styles/popover";
import { ReferralDashboard } from "./views/InternalAnalytics/ReferralDashboard";

export const router = createBrowserRouter([
  {
    element: <TopLevelLayout />,
    children: [
      {
        path: "/",
        element: (
          <motion.div
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            key="mainLayout"
          >
            <ScrollToTop />
            <CondensedSidebarLayout />
          </motion.div>
        ),
        children: [
          {
            element: <Navigate replace to={Paths.ScheduledPosts} />,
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
            element: <Navigate replace to={Paths.UserPreferences} />,
          },
          {
            path: Paths.UserPreferences,
            element: <UserView />,
          },
          {
            path: Paths.ConnectedAccounts,
            element: <UserView />,
          },
          {
            path: Paths.Subscription,
            element: <UserView />,
          },
          {
            path: Paths.AdminPanel,
            element: <AdminView />,
          },
          {
            path: Paths.ReferralDashboard,
            element: <ReferralDashboard />,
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
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            key="importLayout"
          >
            <BulkImportConfirmView />
            <ScrollToTop />
          </motion.div>
        ),
      },
      {
        path: Paths.CreateNewSubscription,
        element: (
          <motion.div
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            key="importLayout"
          >
            <HighLevelSubscriptionPaymentView />
            <ScrollToTop />
          </motion.div>
        ),
      },
      {
        path: Paths.ChangeSubscription,
        element: (
          <motion.div
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            key="importLayout"
          >
            <ChangeSubscriptionView />
            <ScrollToTop />
          </motion.div>
        ),
      },
      {
        path: Paths.ConfirmEmail,
        element: <ConfirmEmailView />,
      },
      {
        path: Paths.ConfirmSubscription,
        element: <ConfirmSubscriptionView />,
      },
    ],
  },
]);

const storedColorMode = localStorage.getItem("chakra-ui-color-mode") as any;

const theTheme = extendTheme(
  {
    colors: {
      ...theme["colors"],
      brand: theme["colors"].blue,
      slate: {
        50: "#f8fafc",
        100: "#f1f5f9",
        200: "#e2e8f0",
        300: "#cbd5e1",
        400: "#94a3b8",
        500: "#64748b",
        600: "#475569",
        700: "#334155",
        800: "#1e293b",
        900: "#0f172a",
        950: "#020617",
      },
      green: {
        "50": "#eefbf5",
        "100": "#d5f6e5",
        "200": "#b4edd2",
        "300": "#7adbb4",
        "400": "#43c493",
        "500": "#20a979",
        "600": "#138862",
        "700": "#0f6d51",
        "800": "#0f5641",
        "900": "#0d4737",
        "950": "#062820",
      },
    },
    config: {
      initialColorMode: storedColorMode ?? "system",
    },
    components: {
      Button: buttonTheme,
      Modal: {
        baseStyle: (props: StyleFunctionProps) => ({
          dialog: {
            bg: props.colorMode === "light" ? "white" : "gray.800",
          },
        }),
      },
      Menu: {
        baseStyle: (props: StyleFunctionProps) => ({
          divider: {
            borderColor: props.colorMode === "light" ? "inherit" : "gray.600",
          },
        }),
      },
      Popover: correctedZIndexPopover,
    },
    fonts: {
      heading: '"Georama Variable", -apple-system, system-ui, sans-serif',
      body: '"Inter Variable", -apple-system, system-ui, sans-serif',
    },
  },
  theme,
);

function TopLevelLayout() {
  Crisp.configure("ffddcbc9-9a9a-4154-b289-62f1dd9f7f42", {
    autoload: false,
  });

  const queryClient = new QueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <ChakraProvider theme={theTheme}>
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
      </ChakraProvider>
    </QueryClientProvider>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
