import { Stack, StackProps } from "aws-cdk-lib";
import {
  BuildSpec,
  ComputeType,
  LinuxArmBuildImage,
  LinuxBuildImage,
} from "aws-cdk-lib/aws-codebuild";
import {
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

    const pipeline = new CodePipeline(this, "Pipeline", {
      // The pipeline name
      pipelineName: "AgentDeploymentPipeline",
      crossAccountKeys: true,
      dockerEnabledForSynth: true,
      // How it will be built and synthesized
      synth: new ShellStep("Synth", {
        // Where the source can be found
        input: CodePipelineSource.connection(
          "chasegarner/agent-for-reddit",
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
          "npm install",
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
      },
      selfMutationCodeBuildDefaults: {
        partialBuildSpec: BuildSpec.fromObject({
          phases: {
            install: {
              commands: ["n 16.15.1"],
            },
          },
        }),
      },
    });

    const betaConfig = getStageConfig("beta");
    const beta = new ApplicationStage(this, "Beta", {
      stageName: "beta",
      stageConfig: betaConfig,
      env: { account: betaConfig.account, region: betaConfig.region },
    });
    const betaStage = pipeline.addStage(beta, {
      pre: [
        new ManualApprovalStep("ManualApproval"),
        new ShellStep("BackendUnitTestStep", {
          commands: ["pip install tox", "cd services", "tox"],
        }),
      ],
      // Integ tests will go here.
      post: [],
    });
  }
}
