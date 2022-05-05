import { Center, Spinner } from "@chakra-ui/react";
import * as React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./Layout";
import { CreatePostView } from "./views/CreateView/CreatePostView";
import { ScheduledPostView } from "./views/ScheduledPosts/ScheduledPostView";
import { reloadUserInfo, useUserInfo } from "./context/UserInfoContext";
import { refreshTokens } from "./utils";
import UserView from "./views/UserSettings/Settings";
import { ContentOverview } from "./views/ContentOverview/ContentOverview";
import { EditPostView } from "./views/CreateView/EditPostView";
import { Paths } from "./routes";
import { CalendarView } from "./views/ScheduledPosts/CalendarView";
import { CompletedPostView } from "./views/ScheduledPosts/CompletedPostView";

export const App = () => {
  const [loggedIn, setLoggedIn] = React.useState<boolean | undefined>(
    undefined
  );
  const { dispatch } = useUserInfo();

  React.useEffect(() => {
    refreshTokens((result) => {
      reloadUserInfo(dispatch);
      setLoggedIn(true);
    });
  }, []);

  if (loggedIn === undefined || loggedIn == false) {
    return <AuthCheck></AuthCheck>;
  }

  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Navigate to={Paths.ScheduledPosts} replace />} />
        <Route path={Paths.CreatePost} element={<CreatePostView />} />
        <Route path={Paths.EditPost} element={<EditPostView />} />
        <Route path={Paths.ScheduledPosts} element={<ScheduledPostView />} />
        <Route path={Paths.CompletedPosts} element={<CompletedPostView />} />
        <Route path={Paths.Calendar} element={<CalendarView />} />
        <Route
          path={Paths.Settings}
          element={<Navigate to={Paths.UserPreferences} replace />}
        />
        <Route path={Paths.UserPreferences} element={<UserView />} />
        <Route path={Paths.RedditAccounts} element={<UserView />} />
        <Route path={Paths.Subscriptions} element={<UserView />} />
        <Route
          path="/sample-content"
          element={<ContentOverview></ContentOverview>}
        ></Route>
        <Route path="*" element={<div>Not found</div>} />
      </Route>
    </Routes>
  );
};

export const AuthCheck = () => {
  return (
    <Center minHeight={"100vh"}>
      <Spinner size={"xl"}></Spinner>
    </Center>
  );
};

export default App;
