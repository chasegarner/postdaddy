import * as cdk from "aws-cdk-lib";
import { ApplicationStage } from "../lib/application-stage";
import { PipelineStack } from "../lib/pipeline-stack";
import { getStageConfig } from "../lib/stage-config";

const app = new cdk.App();

const betaConfig = getStageConfig("beta");
new PipelineStack(app, "Pipeline", {
  env: { account: betaConfig.account, region: betaConfig.region },
});

const devConfig = getStageConfig("dev");
new ApplicationStage(app, "Development", {
  stage: "dev",
  stageConfig: devConfig,
  env: { account: devConfig.account, region: devConfig.region },
  publishWebsites: false,
});

if (process.env["USE_LOCALSTACK"] === "true") {
  const localstackConfig = getStageConfig("localstack");
  new ApplicationStage(app, "LocalStack", {
    stage: "localstack",
    stageConfig: localstackConfig,
    env: { account: localstackConfig.account, region: localstackConfig.region },
    publishWebsites: false,
  });
}

app.synth();
