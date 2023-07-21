import { readFileSync } from "fs";

interface EnabledRumConfig {
  enabled: true;
  config: {
    applicationId: string;
    applicationVersion: string;
    applicationRegion: string;
    innerConfig: {
      sessionSampleRate: number;
      guestRoleArn: string;
      identityPoolId: string;
      endpoint: string;
      telemetries: string[];
      allowCookies: boolean;
      enableXRay: boolean;
    };
  };
}

interface DisabledRumConfig {
  enabled: false;
}

export type RumConfig = EnabledRumConfig | DisabledRumConfig;

export interface StageConfig {
  account: string;
  region: string;
  webDomainName: string;
  baseApiEndpoint: string;
  authApiEndpoint: string;
  applicationSubdomain: string;
  userPool: {
    id: string;
    arn: string;
  };
  alarmTopicArn: string;
  countryWhitelistPerCapita: string[];
  countryWhitelistForConvenience: string[];
  hostedZoneId: string;
  stripePublishableKey: string;
  codestarRoleArn: string;
  rum: RumConfig;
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
