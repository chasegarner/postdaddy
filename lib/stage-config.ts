import { readFileSync } from "fs";

export interface StageConfig {
  account: string;
  region: string;
  webDomainName: string;
  baseApiEndpoint: string;
  authApiEndpoint: string;
  applicationSubdomain: string;
  alarmTopicArn: string;
  countryWhitelistPerCapita: string[];
  countryWhitelistForConvenience: string[];
  hostedZoneId: string;
}

export function getStageConfig(stageName: string): StageConfig {
  const data = readFileSync(`${stageName}.config.json`).toString();
  return JSON.parse(data);
}
