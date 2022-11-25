import { Stack, StackProps } from "aws-cdk-lib";
import {
  BuildSpec,
  ComputeType,
  LinuxArmBuildImage,
} from "aws-cdk-lib/aws-codebuild";
import { Repository } from "aws-cdk-lib/aws-ecr";
import {
  AddStageOpts,
  CodePipeline,
  CodePipelineSource,
  ManualApprovalStep,
  ShellStep,
} from "aws-cdk-lib/pipelines";
import { Construct } from "constructs";
import { ApplicationStage } from "./application-stage";
import { getStageConfig } from "./stage-config";

export class PipelineStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    // TODO: Alarm on pipeline failures.
    super(scope, id, props);

    const repo = Repository.fromRepositoryName(
      this,
      "BuildRepoRep",
      "postdaddy-custom-images"
    );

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
            connectionArn:
              "arn:aws:codestar-connections:us-west-2:257527685719:connection/ba74fe62-7664-499a-8a45-4f36fb0e7594",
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
        buildEnvironment: {
          buildImage: LinuxArmBuildImage.fromEcrRepository(repo),
          computeType: ComputeType.LARGE,
        },
        partialBuildSpec: BuildSpec.fromObject({
          phases: {
            install: {
              commands: ["n 18.12.1"],
            },
          },
        }),
      },
    });

    const stageOptions: AddStageOpts = {
      pre: [
        new ManualApprovalStep("ManualApproval"),
        new ShellStep("BackendUnitTestStep", {
          commands: ["pip install tox", "cd services", "tox"],
        }),
      ],
      // Integ tests will go here.
      post: [],
    };

    const betaConfig = getStageConfig("beta");
    const beta = new ApplicationStage(this, "Beta", {
      stage: "beta",
      stageConfig: betaConfig,
      env: { account: betaConfig.account, region: betaConfig.region },
      publishWebsites: true,
    });
    const betaStage = pipeline.addStage(beta, stageOptions);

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
