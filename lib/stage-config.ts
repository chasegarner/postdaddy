import { readFileSync } from "fs";

export interface StageConfig {
  account: string;
  region: string;
  webDomainName: string;
  baseApiEndpoint: string;
  authApiEndpoint: string;
  paymentApiEndpoint: string;
  applicationSubdomain: string;
  alarmTopicArn: string;
  countryWhitelistPerCapita: string[];
  countryWhitelistForConvenience: string[];
  hostedZoneId: string;
  stripePublishableKey: string;
  codestarRoleArn: string;
}

export function getStageConfig(stageName: string): StageConfig {
  const data = readFileSync(`${stageName}.config.json`).toString();
  return JSON.parse(data);
}

export interface GlobalConfig {
  federationSecretsArn: string;
}

export function getGlobalConfig(): GlobalConfig {
  const data = readFileSync("global.config.json").toString();
  return JSON.parse(data);
}
