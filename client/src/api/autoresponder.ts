import { AutoResponder } from "../model/autoresponder";
import { runGetRequest } from "../utils";
import { AsyncApiResponse, getApiEndpoint, makeApiResponse } from "./base";

export async function getAutoresponders(): AsyncApiResponse<AutoResponder[]> {
  const response = await runGetRequest(getApiEndpoint("reddit/autoresponder"));
  return makeApiResponse(response);
}
