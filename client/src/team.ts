import { Request } from "superagent";
import { ApplicationContext } from "./api/context";
import { useReloadApplicationState } from "./context/UserInfoContext";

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

export function getActiveTeam(appContext: ApplicationContext) {
  const teamId = getActiveTeamId();
  return appContext.user.teams?.find((team) => team.id === teamId);
}

export function isTeamAdmin(appContext: ApplicationContext) {
  const team = getActiveTeam(appContext);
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
  reloadApplicationState: ReturnType<typeof useReloadApplicationState>,
) {
  clearAllSpoofing();
  localStorage.setItem("spoofedEmail", spoofedEmail);
  return await reloadApplicationState({
    reloadPage: true,
    onFail: () => localStorage.removeItem("spoofedEmail"),
  });
}

export async function attemptSwitchTeam(
  teamId: string | undefined,
  contextId: string | undefined,
  reloadApplicationState: ReturnType<typeof useReloadApplicationState>,
) {
  if (teamId === getActiveTeamId() && contextId === getActiveContextId()) {
    return;
  }
  if (teamId === undefined || contextId === undefined) {
    localStorage.removeItem("team");
    localStorage.removeItem("context");
  } else {
    localStorage.setItem("team", teamId);
    localStorage.setItem("context", contextId);
  }
  return await reloadApplicationState({
    reloadPage: true,
    onFail: () => {
      localStorage.removeItem("team");
      localStorage.removeItem("context");
    },
  });
}

export async function unsetTeam(
  reloadApplicationState: ReturnType<typeof useReloadApplicationState>,
) {
  await attemptSwitchTeam(undefined, undefined, reloadApplicationState);
}
