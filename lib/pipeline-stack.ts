import { Stack, StackProps } from "aws-cdk-lib";
import { ComputeType, LinuxBuildImage } from "aws-cdk-lib/aws-codebuild";
import {
  CodePipeline,
  CodePipelineSource,
  ShellStep,
} from "aws-cdk-lib/pipelines";
import { Construct } from "constructs";
import { ApplicationStage } from "./application-stage";
import { getStageConfig } from "./stage-config";

export class PipelineStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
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
          "npm run build -- --env stage=first --env service_url=app.null",
          "cd ../home",
          "npm install",
          "npm run build -- --env stage=first --env service_url=app.null",
          "cd ..",
          "npm install",
          "npm run build",
          "npx cdk synth",
        ],
      }),
      codeBuildDefaults: {
        buildEnvironment: {
          buildImage: LinuxBuildImage.AMAZON_LINUX_2_ARM_2,
          computeType: ComputeType.LARGE,
        },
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
        new ShellStep("BuildWebServices", {
          commands: [
            "cd client",
            "npm install",
            "npm run build -- --env stage=$STAGE_NAME --env service_url=$DOMAIN_NAME",
            "cd ../home",
            "npm install",
            "npm run build -- --env stage=$STAGE_NAME --env service_url=$DOMAIN_NAME",
          ],
          env: {
            DOMAIN_NAME: beta.domainName,
            STAGE_NAME: beta.stage,
          },
        }),
      ],
      post: [],
    });
  }
}
