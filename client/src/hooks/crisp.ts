import React from "react";
import { Crisp } from "crisp-sdk-web";
import { useIsDesktop } from "./desktop";
import { useApplicationData } from "@/context/ApplicationStateContext";

export function useConfigureCrisp() {
  React.useEffect(() => {
    Crisp.configure("ffddcbc9-9a9a-4154-b289-62f1dd9f7f42", {
      autoload: false,
    });
  }, []);
}

export function useLoadCrisp() {
  const { user } = useApplicationData();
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
}

export function useHideCrispOnMobile() {
  const { user } = useApplicationData();
  const isDesktop = useIsDesktop();

  React.useEffect(() => {
    if (user.spoofed) {
      return;
    }
    if (!isDesktop) {
      Crisp.chat.hide();
    }
    return () => Crisp.chat.show();
  }, [isDesktop, user]);
}

export function useShowCrisp() {
  const { user } = useApplicationData();
  React.useEffect(() => {
    if (!user.spoofed) {
      Crisp.chat.show();
    }
  }, [user]);
}

export function useHideCrisp() {
  const { user } = useApplicationData();
  React.useEffect(() => {
    if (!user.spoofed) {
      Crisp.chat.hide();
    }
  }, [user]);
}

export function hideCrisp() {
  Crisp.chat.hide();
}
