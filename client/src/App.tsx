import * as React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { CreatePostView } from "./views/CreateView/CreatePostView";
import { ScheduledPostView } from "./views/ScheduledPosts/ScheduledPostView";
import { reloadUserInfo, useUserInfo } from "./context/UserInfoContext";
import UserView from "./views/UserSettings/Settings";
import { EditPostView } from "./views/CreateView/EditPostView";
import { Paths } from "./routes";
import { CalendarView } from "./views/ScheduledPosts/CalendarView";
import { CompletedPostView } from "./views/ScheduledPosts/CompletedPostView";
import { ConfirmEmailView } from "./views/ConfirmEmailView";
import { LoadingView } from "./views/LoadingView";
import { FailedPostsView } from "./views/ScheduledPosts/FailedPostsView";
import { AutoResponderView } from "./views/AutoResponder/AutoResponderView";
import { ManageTeam } from "./views/ManageTeam/ManageTeam";
import { NotFoundView } from "./components/NotFoundView";
import {
  Button,
  Center,
  Code,
  Heading,
  Stack,
  useColorMode,
} from "@chakra-ui/react";
import { logout } from "./api/logout";
import { loadStripeContext, useStripeContext } from "./context/StripeContext";
import { HighLevelSubscriptionPaymentView } from "./views/Subscription/SubscriptionPaymentView";
import { SubredditInsightsView } from "./views/Insights/SubredditInsightsView";
import { CreatorInsightsView } from "./views/Insights/CreatorInsightsView";
import { clearAllSpoofing } from "./team";
import { BulkImportHomeView } from "./views/BulkImport/BulkImportHomeView";
import { ProcessLayout } from "./layout/ProcessLayout";
import { BulkImportConfirmView } from "./views/BulkImport/BulkImportConfirmView";
import { motion, AnimatePresence } from "framer-motion";
import { CondensedSidebarLayout } from "./layout/AppLayout";
import { PostAnalyticsView } from "./views/PostAnalytics/PostAnalyticsView";
import { ContentInspirationView } from "./views/Inspiration/ContentInspirationView";
import { MyContentView } from "./views/MyContent/MyContentView";

export const App = () => {
  const [loggedIn, setLoggedIn] = React.useState<boolean | undefined>(
    undefined
  );
  const [problem, setProblem] = React.useState<any | undefined>();

  const userInfo = useUserInfo();
  const stripeInfo = useStripeContext();
  const { colorMode, toggleColorMode } = useColorMode();

  function updateColorMode() {
    const newMode = userInfo.state.userInfo.settings?.color_mode;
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
  }, [userInfo.state]);

  async function getContextOnInitialPageLoad() {
    const [success, response] = await reloadUserInfo(userInfo.dispatch);
    if (!success) {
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
    return (
      <Center height={"90vh"}>
        <Stack>
          <Heading size={"md"}>Error</Heading>
          <Code>{JSON.stringify(problem)}</Code>
          <Button colorScheme={"red"} onClick={() => logout()}>
            Logout
          </Button>
        </Stack>
      </Center>
    );
  }

  if (loggedIn === undefined || loggedIn == false) {
    return <LoadingView />;
  }

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route
          path="/"
          element={
            <motion.div
              key={"mainLayout"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <CondensedSidebarLayout setLoggedIn={setLoggedIn} />
            </motion.div>
          }
        >
          <Route
            index
            element={<Navigate to={Paths.ScheduledPosts} replace />}
          />
          <Route path={Paths.CreatePost} element={<CreatePostView />} />
          <Route path={Paths.EditPost} element={<EditPostView />} />
          <Route path={Paths.ScheduledPosts} element={<ScheduledPostView />} />
          <Route path={Paths.CompletedPosts} element={<CompletedPostView />} />
          <Route path={Paths.FailedPosts} element={<FailedPostsView />} />
          <Route path={Paths.Calendar} element={<CalendarView />} />
          <Route path={Paths.ImportPosts} element={<BulkImportHomeView />} />
          <Route path={Paths.PostAnalytics} element={<PostAnalyticsView />} />
          <Route path={Paths.AutoResponder} element={<AutoResponderView />} />
          <Route path={Paths.MyContent} element={<MyContentView />} />
          <Route
            path={Paths.SubredditInsights}
            element={<SubredditInsightsView />}
          />
          <Route
            path={Paths.CreatorInsights}
            element={<CreatorInsightsView />}
          />
          <Route
            path={Paths.Inspiration}
            element={<ContentInspirationView />}
          />
          <Route
            path={Paths.Settings}
            element={<Navigate to={Paths.UserPreferences} replace />}
          />
          <Route path={Paths.UserPreferences} element={<UserView />} />
          <Route path={Paths.RedditAccounts} element={<UserView />} />
          <Route path={Paths.Subscription} element={<UserView />} />
          <Route path={Paths.Teams} element={<UserView />} />
          <Route path={Paths.ManageTeam} element={<ManageTeam />} />
          <Route path="*" element={<NotFoundView />} />
        </Route>
        <Route
          path={Paths.ImportPostsConfirm}
          element={
            <motion.div
              key={"importLayout"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <BulkImportConfirmView />
            </motion.div>
          }
        />
        <Route
          path={Paths.CreateNewSubscription}
          element={
            <motion.div
              key={"importLayout"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <HighLevelSubscriptionPaymentView />
            </motion.div>
          }
        />
        <Route path={Paths.ConfirmEmail} element={<ConfirmEmailView />} />
      </Routes>
    </AnimatePresence>
  );
};

export default App;
