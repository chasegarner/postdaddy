import { Center, Spinner } from "@chakra-ui/react";
import * as React from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "./Layout";
import { CreatePostView } from "./views/CreateView/CreatePostView";
import ScheduledPostView from "./views/ScheduledPosts/ScheduledPostView";
import { reloadUserInfo, useUserInfo } from "./context/UserInfoContext";
import { refreshTokens } from "./utils";
import UserView from "./views/UserSettings/Settings";
import { MainContent } from "./views/MainContent";
import { ContentOverview } from "./views/ContentOverview/ContentOverview";
import { EditPostView } from "./views/CreateView/EditPostView";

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
        <Route index element={<MainContent></MainContent>}></Route>
        <Route path="/create-post" element={<CreatePostView />} />
        <Route path="/edit-post/:postId" element={<EditPostView />} />
        <Route path="/scheduled-posts" element={<ScheduledPostView />} />
        <Route path="/settings" element={<UserView />} />
        <Route
          path="/sample-content"
          element={<ContentOverview></ContentOverview>}
        ></Route>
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
