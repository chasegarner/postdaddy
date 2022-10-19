import { Invite, TeamRole } from "../model/app-context";
import {
  runDeleteRequest,
  runGetRequest,
  runPostRequest,
  runPutRequest,
} from "../utils";
import {
  AsyncApiResponse,
  GenericSuccessResponse,
  getApiEndpoint,
  makeApiResponse,
} from "./base";

export interface User {
  name: string;
  email: string;
  image: string;
  confirmed: boolean;
  role: TeamRole;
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
  contextId: string
): AsyncApiResponse<InviteUsersResponse> {
  const response = await runPostRequest(getApiEndpoint("teams/invite"), {
    emails: emails,
    team_id: teamId,
    contexts: [contextId],
  });
  return makeApiResponse(response);
}

export async function deleteUsersFromTeam(
  teamId: string,
  emails: string[]
): AsyncApiResponse<DeleteUsersResponse> {
  const response = await runDeleteRequest(getApiEndpoint("team/users"), {
    team_id: teamId,
    emails,
  });
  return makeApiResponse(response);
}

export async function addTeam(
  name: string,
  description: string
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
  description?: string
) {
  const response = await runPutRequest(getApiEndpoint("team"), {
    team_id: teamId,
    name,
    description,
  });
  return makeApiResponse(response);
}

export async function deleteTeam(
  teamId: string
): AsyncApiResponse<DeleteTeamResponse> {
  const response = await runDeleteRequest(getApiEndpoint("team"), {
    team_id: teamId,
  });
  return makeApiResponse(response);
}

export async function respondToInvite(
  invite: Invite,
  choice: "accept" | "deny"
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runPutRequest(getApiEndpoint("teams/invite"), {
    team_id: invite.id,
    choice,
  });
  return makeApiResponse(response);
}

export async function leaveTeam(
  teamId: string
): AsyncApiResponse<GenericSuccessResponse> {
  const response = await runDeleteRequest(getApiEndpoint("team/membership"), {
    team_id: teamId,
  });
  return makeApiResponse(response);
}
