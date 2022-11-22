import React from "react";
import { updateSettings } from "../api/settings";
import { useUserInfo } from "../context/UserInfoContext";
import { Alert } from "./Alert";

// const messages: Record<string, Omit<AlertProps, "onClose" | "isVisible">> = {
//   has_seen_alpha_banner: {
//     title: "Welcome to PostDaddy!",
//     message: "This is alpha release software. Please report any weirdness",

//   }
// }

export function SitewideNotifications() {
  const userInfo = useUserInfo();
  const settings = userInfo.state.userInfo.settings;
  if (settings === undefined) {
    return null;
  }
  const hasSeenAlphaBanner = settings.has_seen_alpha_banner;

  const [bannerVisible, setBannerVisible] = React.useState(
    !hasSeenAlphaBanner ?? true
  );

  if (!hasSeenAlphaBanner) {
    return (
      <Alert
        title="PostDaddy for Reddit"
        message="Welcome to the alpha release of PostDaddy! Please report any weirdness."
        isVisible={bannerVisible}
        onClose={async () => {
          await updateSettings(
            { has_seen_alpha_banner: true },
            userInfo.dispatch
          );
          setBannerVisible(false);
        }}
      ></Alert>
    );
  }

  return null;
}
