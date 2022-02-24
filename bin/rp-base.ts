#!/usr/bin/env node
import "source-map-support/register";
import * as cdk from "aws-cdk-lib";
import { FixedResourceStack } from "../lib/fixed-resource-stack";
import { UserResourceStack } from "../lib/user-stack";
import { readFileSync } from "fs";
import { HomepageAppStack } from "../lib/client-app-stack";
import { AuthorizerAppStack } from "../lib/authorizer-app-stack";

const app = new cdk.App();

const config = getStageConfig("beta");
const domain = config["endpoint"];

const fixedResourceStack = new FixedResourceStack(app, "FixedResourceStack", {
  env: { account: "030855387310", region: "us-west-2" },
  stage: "beta",
  domain,
});

const userResourceStack = new UserResourceStack(app, "UserResourceStack", {
  env: { account: "030855387310", region: "us-west-2" },
  domain,
});

new AuthorizerAppStack(app, "AuthorizerAppStack", {
  env: { account: "030855387310", region: "us-west-2" },
  stage: "beta",
  domainName: domain,
  fixedResourceStack,
  userResourceStack,
});

new HomepageAppStack(app, "HomepageAppStack", {
  env: { account: "030855387310", region: "us-west-2" },
  stage: "beta",
  fixedResourceStack,
  domain,
});

function getStageConfig(stage: string) {
  const data = readFileSync(`${stage}.config.json`).toString();
  return JSON.parse(data);
}
