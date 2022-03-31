#!/usr/bin/env node
import "source-map-support/register";
import * as cdk from "aws-cdk-lib";
import { CertificateStack } from "../lib/certificate-stack";
import { UserPoolStack } from "../lib/user-stack";
import { readFileSync } from "fs";
import { HomepageAppStack } from "../lib/homepage-app-stack";
import { AuthenticationServiceStack } from "../lib/authentication-service-stack";
import { WebClientAppStack } from "../lib/web-client-app-stack";
import { PostLoaderServiceStack } from "../lib/post-loader-service-stack";
import { AuthorizerServiceStack } from "../lib/authorizer-service-stack";
import { PostSchedulerServiceStack } from "../lib/post-scheduler-service-stack";
import { PostSubmissionServiceStack } from "../lib/post-submission-service-stack";
import { PaymentServiceStack } from "../lib/payment-service-stack";
import { UsageTrackerServiceStack } from "../lib/usage-tracker-service-stack";
import { UsageTableStack } from "../lib/usage-table-stack";

const app = new cdk.App();

const stage = "beta";
const config = getStageConfig(stage);
const account = config["account"];
const region = config["region"];
const domainName = config["domainName"];
const alarmTopicArn = config["alarmTopicArn"];
const countryWhitelistPerCapita: string[] = config["countryWhitelistPerCapita"];
const countryWhitelistForConvenience: string[] =
  config["countryWhitelistForConvenience"];
const countryWhitelist = countryWhitelistPerCapita.concat(
  countryWhitelistForConvenience
);

const certificateStack = new CertificateStack(app, "Certificates", {
  env: { account, region },
  stage,
  domainName,
});

const userPoolStack = new UserPoolStack(app, "UserPool", {
  env: { account, region },
  domainName,
});

new AuthenticationServiceStack(app, "AuthenticationService", {
  env: { account, region },
  stage,
  domainName,
  certificateStack,
  userPoolStack,
});

new HomepageAppStack(app, "HomepageApp", {
  env: { account, region },
  stage,
  certificateStack,
  domainName,
  countryWhitelist,
});

new WebClientAppStack(app, "WebClientApp", {
  env: { account, region },
  domainName,
  cloudfrontCertificateArn:
    certificateStack.cloudfrontCertificate.certificateArn,
  applicationSubdomain: config["applicationSubdomain"],
  hostedZone: certificateStack.hostedZone,
  countryWhitelist,
});

const authorizerServiceStack = new AuthorizerServiceStack(
  app,
  "AuthorizerService",
  {
    env: { account, region },
    stage,
    alarmTopicArn,
    userPoolId: userPoolStack.userPool.userPoolId,
  }
);

const paymentServiceStack = new PaymentServiceStack(app, "PaymentService", {
  env: { account, region },
  stage,
  domainName,
  certificate: certificateStack.localCertificate,
  hostedZone: certificateStack.hostedZone,
});

const usageTableStack = new UsageTableStack(app, "UsageTable", {
  env: { account, region },
  stage,
});

const postSchedulerServiceStack = new PostSchedulerServiceStack(
  app,
  "PostSchedulerService",
  {
    env: { account, region },
    domainName,
    userPoolArn: userPoolStack.userPool.userPoolArn,
    certificateArn: certificateStack.localCertificate.certificateArn,
    stage,
    authorizerServiceStack,
    alarmTopicArn,
    hostedZone: certificateStack.hostedZone,
    subscriptionsTable: paymentServiceStack.subscriptionsTable,
    usageTable: usageTableStack.usageTable,
  }
);

const usageTrackerServiceStack = new UsageTrackerServiceStack(
  app,
  "UsageTrackerService",
  {
    env: { account, region },
    stage,
    subscriptionsTable: paymentServiceStack.subscriptionsTable,
    redditAccountsTable: postSchedulerServiceStack.redditAccountsTable,
    usageTable: usageTableStack.usageTable,
    redditPostsTable: postSchedulerServiceStack.table,
  }
);

const postSubmissionServiceStack = new PostSubmissionServiceStack(
  app,
  "PostSubmissionService",
  {
    env: { account, region },
    stage: stage,
    authorizationTableName:
      postSchedulerServiceStack.redditAccountsTable.tableName,
  }
);

new PostLoaderServiceStack(app, "PostLoaderService", {
  env: { account, region },
  stage,
  postTable: postSchedulerServiceStack.table,
  dateIndexName: postSchedulerServiceStack.dateIndexName,
  postQueue: postSubmissionServiceStack.queue,
  alarmTopicArn,
  subscriptionTable: paymentServiceStack.subscriptionsTable,
  usageTable: usageTableStack.usageTable,
});

function getStageConfig(stage: string) {
  const data = readFileSync(`${stage}.config.json`).toString();
  return JSON.parse(data);
}
