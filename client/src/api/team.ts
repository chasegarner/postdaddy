import { Invite, TeamRole } from "@/model/app-context";
import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "@/client";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "@/api/base";

export interface User {
  name: string;
  email: string;
  image: string;
  confirmed: boolean;
  role: TeamRole;
  id: string;
}

interface CreateTeamResponse extends GenericSuccessResponse {
  created: string;
}

interface InviteUsersResponse extends GenericSuccessResponse {
  invitees: string[];
}

interface DeleteUsersResponse extends GenericSuccessResponse {
  deleted: string[];
}

interface DeleteTeamResponse extends GenericSuccessResponse {
  deleted: string;
}

export async function getUsers(teamId: string): AsyncApiResponse<User[]> {
  const response = await runGetRequest(getApiEndpoint("team/users"), {
    team_id: teamId,
  });
  return makeApiResponse(response);
}

export async function inviteUsers(
  emails: string[],
  teamId: string,
  contextId: string,
): AsyncApiResponse<InviteUsersResponse> {
  const response = await runPostRequest(getApiEndpoint("teams/invite"), {
    emails,
    team_id: teamId,
    contexts: [contextId],
  });
  return makeApiResponse(response);
}

export async function deleteUsersFromTeam(
  teamId: string,
  emails: string[],
): AsyncApiResponse<DeleteUsersResponse> {
  const response = await runDeleteRequest(getApiEndpoint("team/users"), {
    team_id: teamId,
    emails,
  });
  return makeApiResponse(response);
}

export async function addTeam(
  name: string,
  description: string,
): AsyncApiResponse<CreateTeamResponse> {
  const response = await runPostRequest(getApiEndpoint("team"), {
    name,
    description,
  });
  return makeApiResponse(response);
}

export async function updateTeam(
  teamId: string,
  name?: string,
  description?: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("team"), {
    team_id: teamId,
    name,
    description,
  });
  return makeApiResponse(response);
}

export async function deleteTeam(
  teamId: string,
): AsyncApiResponse<DeleteTeamResponse> {
  const response = await runDeleteRequest(getApiEndpoint("team"), {
    team_id: teamId,
  });
  return makeApiResponse(response);
}

export async function respondToInvite(
  invite: Invite,
  choice: "accept" | "deny",
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("teams/invite"), {
    team_id: invite.id,
    choice,
  });
  return makeApiResponse(response);
}

export async function leaveTeam(
  teamId: string,
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runDeleteRequest(getApiEndpoint("team/membership"), {
    team_id: teamId,
  });
  return makeApiResponse(response);
}

interface PromoteUserResponse extends GenericSuccessResponse {
  promoted: string;
}

export async function promoteUser(
  userId: string,
  teamId: string,
): AsyncApiResponse<PromoteUserResponse> {
  const response = await runPutRequest(getApiEndpoint("team/user/promote"), {
    team_id: teamId,
    user_id: userId,
  });
  return makeApiResponse(response);
}

interface DemoteUserResponse extends GenericSuccessResponse {
  demoted: string;
}

export async function demoteUser(
  userId: string,
  teamId: string,
): AsyncApiResponse<DemoteUserResponse> {
  const response = await runPutRequest(getApiEndpoint("team/user/demote"), {
    team_id: teamId,
    user_id: userId,
  });
  return makeApiResponse(response);
}
