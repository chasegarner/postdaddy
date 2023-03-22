import { Stack, StackProps } from "aws-cdk-lib";
import {
  BuildEnvironmentVariableType,
  BuildSpec,
  ComputeType,
  LinuxArmBuildImage,
} from "aws-cdk-lib/aws-codebuild";
import { Repository } from "aws-cdk-lib/aws-ecr";
import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  AddStageOpts,
  CodePipeline,
  CodePipelineSource,
  ManualApprovalStep,
  ShellStep,
} from "aws-cdk-lib/pipelines";
import { Construct } from "constructs";
import { ApplicationStage } from "./application-stage";
import { getGlobalConfig, getStageConfig } from "./stage-config";

export class PipelineStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    // TODO: Alarm on pipeline failures.
    super(scope, id, props);

    const repo = Repository.fromRepositoryName(
      this,
      "BuildRepoRep",
      "postdaddy-custom-images"
    );

    const globalConfig = getGlobalConfig();
    const betaConfig = getStageConfig("beta");

    const pipeline = new CodePipeline(this, "Pipeline", {
      // The pipeline name
      pipelineName: "PostDaddy",
      crossAccountKeys: true,
      dockerEnabledForSynth: true,
      // How it will be built and synthesized
      synth: new ShellStep("Synth", {
        // Where the source can be found
        input: CodePipelineSource.connection(
          "chasegarner/postdaddy",
          "master",
          {
            connectionArn: betaConfig.codestarRoleArn,
          }
        ),
        // Install dependencies, build and run cdk synth
        commands: [
          "cd client",
          "npm install",
          "npm run build",
          "cd ../home",
          "npm install --force",
          "npm run build-beta",
          "mv public public-beta",
          "npm run build",
          "cd ..",
          "npm install",
          "npm run build",
          "npx cdk synth",
        ],
      }),
      codeBuildDefaults: {
        buildEnvironment: {
          buildImage: LinuxArmBuildImage.AMAZON_LINUX_2_STANDARD_2_0,
          computeType: ComputeType.LARGE,
        },
        // This is a temporary workaround because AZLX 2.0 ARM doesn't use Node.js 16 by default.
        // It can be removed someday.
        partialBuildSpec: BuildSpec.fromObject({
          phases: {
            install: {
              commands: ["n 16.15.1"],
            },
          },
        }),
      },
      synthCodeBuildDefaults: {
        rolePolicy: [
          new PolicyStatement({
            actions: [
              "secretsmanager:GetResourcePolicy",
              "secretsmanager:DescribeSecret",
              "secretsmanager:ListSecretVersionIds",
              "secretsmanager:ListSecrets",
            ],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: ["secretsmanager:GetSecretValue"],
            resources: [globalConfig.federationSecretsArn],
            effect: Effect.ALLOW,
          }),
        ],
        buildEnvironment: {
          buildImage: LinuxArmBuildImage.fromEcrRepository(repo),
          computeType: ComputeType.LARGE,
          environmentVariables: {
            POSTDADDY_FACEBOOK_APP_ID: {
              type: BuildEnvironmentVariableType.SECRETS_MANAGER,
              value: "FederationSecrets:facebook_id",
            },
            POSTDADDY_FACEBOOK_APP_SECRET: {
              type: BuildEnvironmentVariableType.SECRETS_MANAGER,
              value: "FederationSecrets:facebook_secret",
            },
            POSTDADDY_GOOGLE_APP_ID: {
              type: BuildEnvironmentVariableType.SECRETS_MANAGER,
              value: "FederationSecrets:google_id",
            },
            POSTDADDY_GOOGLE_APP_SECRET: {
              type: BuildEnvironmentVariableType.SECRETS_MANAGER,
              value: "FederationSecrets:google_secret",
            },
          },
        },
        partialBuildSpec: BuildSpec.fromObject({
          phases: {
            install: {
              commands: ["n 18.12.1"],
            },
          },
        }),
      },
      useChangeSets: false,
    });

    // Disabled cause Python 3.10 isn't in the codebuild images by default...
    // const unitTestStep = new ShellStep("BackendUnitTestStep", {
    //   commands: ["pip install tox", "cd services", "tox"],
    // });

    const stageOptions: AddStageOpts = {
      pre: [new ManualApprovalStep("ManualApproval")], // unitTestStep],
      // Integ tests will go here.
      post: [],
    };

    const beta = new ApplicationStage(this, "Beta", {
      stage: "beta",
      stageConfig: betaConfig,
      env: { account: betaConfig.account, region: betaConfig.region },
      publishWebsites: true,
    });
    const betaStage = pipeline.addStage(beta, {
      // pre: [unitTestStep],
    });

    const prodConfig = getStageConfig("prod");
    const prod = new ApplicationStage(this, "Prod", {
      stage: "prod",
      stageConfig: prodConfig,
      env: { account: prodConfig.account, region: prodConfig.region },
      publishWebsites: true,
    });
    const prodStage = pipeline.addStage(prod, stageOptions);
  }
}
