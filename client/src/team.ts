import { Request } from "superagent";
import { reloadUserInfo, useUserInfo } from "./context/UserInfoContext";

export function getActiveTeamId() {
  return localStorage.getItem("team") ?? undefined;
}

export function isTeamSelected() {
  return getActiveTeamId() !== undefined;
}

export function getActiveContextId() {
  return localStorage.getItem("context") ?? undefined;
}

function getSpoofedEmail() {
  return localStorage.getItem("spoofedEmail") ?? undefined;
}

export function clearAllSpoofing() {
  localStorage.removeItem("spoofedEmail");
  localStorage.removeItem("team");
  localStorage.removeItem("context");
}

export function getActiveTeam(userInfo: ReturnType<typeof useUserInfo>) {
  const teamId = getActiveTeamId();
  return userInfo.state.userInfo.teams?.find((team) => team.id === teamId);
}

export function isTeamAdmin(userInfo: ReturnType<typeof useUserInfo>) {
  const team = getActiveTeam(userInfo);
  return team && team.role !== "member";
}

export function addSpoofHeadersToRequest(request: Request) {
  const spoofedEmail = getSpoofedEmail();
  if (spoofedEmail !== undefined) {
    request.set("x-spoof", spoofedEmail);
  }

  const team = getActiveTeamId();
  if (team !== undefined) {
    request.set("x-as", team);
  }

  const context = getActiveContextId();
  if (context !== undefined) {
    request.set("x-context", context);
  }
}

export async function attemptSpoof(
  spoofedEmail: string,
  userInfo: ReturnType<typeof useUserInfo>
) {
  clearAllSpoofing();
  localStorage.setItem("spoofedEmail", spoofedEmail);
  return await reloadUserInfo(userInfo.dispatch, true, () =>
    localStorage.removeItem("spoofedEmail")
  );
}

export async function attemptSwitchTeam(
  teamId: string | undefined,
  contextId: string | undefined,
  userInfo: ReturnType<typeof useUserInfo>
) {
  if (teamId == getActiveTeamId() && contextId == getActiveContextId()) {
    return;
  }
  if (teamId === undefined || contextId === undefined) {
    localStorage.removeItem("team");
    localStorage.removeItem("context");
  } else {
    localStorage.setItem("team", teamId);
    localStorage.setItem("context", contextId);
  }
  return await reloadUserInfo(userInfo.dispatch, true, () => {
    localStorage.removeItem("team");
    localStorage.removeItem("context");
  });
}

export async function unsetTeam(userInfo: ReturnType<typeof useUserInfo>) {
  await attemptSwitchTeam(undefined, undefined, userInfo);
}
