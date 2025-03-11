import { z } from "zod";
import { Invite, teamRoleSchema } from "@/model/app-context";
import {
  ApiResponse,
  makeApiEndpoint,
  makeDeleteRequest,
  makeGetRequest,
  makePostRequest,
  makePutRequest,
  nullResponse,
} from "@/api/base";

const teamUserSchema = z.object({
  name: z.string(),
  email: z.string(),
  image: z.string(),
  confirmed: z.boolean(),
  role: teamRoleSchema,
  id: z.string(),
});
export type TeamUser = z.infer<typeof teamUserSchema>;

const getTeamUsersResponseSchema = z.array(teamUserSchema);
type GetTeamUsersResponse = z.infer<typeof getTeamUsersResponseSchema>;

export async function getUsers(
  teamId: string,
): ApiResponse<GetTeamUsersResponse> {
  return await makeGetRequest(
    makeApiEndpoint(`/teams/${teamId}/users`),
    getTeamUsersResponseSchema,
  );
}

const inviteUsersResponseSchema = z.object({
  invitees: z.array(z.string()),
});
type InviteUsersResponse = z.infer<typeof inviteUsersResponseSchema>;

export async function inviteUsers(
  emails: string[],
  teamId: string,
  contextId: string,
): ApiResponse<InviteUsersResponse> {
  return await makePostRequest(
    makeApiEndpoint(`/teams/${teamId}/invite`),
    inviteUsersResponseSchema,
    { json: { emails, contexts: [contextId] } },
  );
}

const deleteUsersResponseSchema = z.object({
  deleted: z.array(z.string()),
});
type DeleteUsersResponse = z.infer<typeof deleteUsersResponseSchema>;

export async function deleteUsersFromTeam(
  teamId: string,
  emails: string[],
): ApiResponse<DeleteUsersResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/teams/${teamId}/users`),
    deleteUsersResponseSchema,
    { json: { emails } },
  );
}

const createTeamResponseSchema = z.object({
  created: z.string(),
});
type CreateTeamResponse = z.infer<typeof createTeamResponseSchema>;

export async function addTeam(
  name: string,
  description: string,
): ApiResponse<CreateTeamResponse> {
  return await makePostRequest(
    makeApiEndpoint("/teams"),
    createTeamResponseSchema,
    { json: { name, description } },
  );
}

export async function updateTeam(
  teamId: string,
  name?: string,
  description?: string,
): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint(`/teams/${teamId}`),
    nullResponse,
    { json: { name, description } },
  );
}

const deleteTeamResponseSchema = z.object({
  deleted: z.string(),
});
type DeleteTeamResponse = z.infer<typeof deleteTeamResponseSchema>;

export async function deleteTeam(
  teamId: string,
): ApiResponse<DeleteTeamResponse> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/teams/${teamId}`),
    deleteTeamResponseSchema,
  );
}

export async function respondToInvite(
  invite: Invite,
  choice: "accept" | "deny",
): ApiResponse<null> {
  return await makePutRequest(
    makeApiEndpoint(`/teams/${invite.id}/invite`),
    nullResponse,
    { json: { choice } },
  );
}

export async function leaveTeam(teamId: string): ApiResponse<null> {
  return await makeDeleteRequest(
    makeApiEndpoint(`/teams/${teamId}/membership`),
    nullResponse,
  );
}

const promoteUserResponseSchema = z.object({
  promoted: z.string(),
});
type PromoteUserResponse = z.infer<typeof promoteUserResponseSchema>;

export async function promoteUser(
  userId: string,
  teamId: string,
): ApiResponse<PromoteUserResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/teams/${teamId}/user/${userId}/promote`),
    promoteUserResponseSchema,
  );
}

const demoteUserResponseSchema = z.object({
  demoted: z.string(),
});
type DemoteUserResponse = z.infer<typeof demoteUserResponseSchema>;

export async function demoteUser(
  userId: string,
  teamId: string,
): ApiResponse<DemoteUserResponse> {
  return await makePutRequest(
    makeApiEndpoint(`/teams/${teamId}/user/${userId}/demote`),
    demoteUserResponseSchema,
  );
}
