import { Stack, StackProps } from "aws-cdk-lib";
import { BuildSpec, PipelineProject, Project } from "aws-cdk-lib/aws-codebuild";
import {
  Action,
  Artifact,
  CfnPipeline,
  IStage,
  Pipeline,
} from "aws-cdk-lib/aws-codepipeline";
import {
  CodeBuildAction,
  CodeStarConnectionsSourceAction,
  GitHubSourceAction,
} from "aws-cdk-lib/aws-codepipeline-actions";
import { Construct } from "constructs";
import { ApplicationConfigStack } from "./application-config-stack";

interface ConfigurationPipelineStackProps extends StackProps {
  stage: string;
  appConfigStack: ApplicationConfigStack;
}

export class ConfigurationPipelineStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: ConfigurationPipelineStackProps
  ) {
    super(scope, id, props);

    const pipeline = new Pipeline(this, "ConfigurationPipeline", {
      pipelineName: "AgentConfigurationPipeline",
    });

    const sourceStage = pipeline.addStage({ stageName: "Source" });
    const sourceOutput = new Artifact();
    sourceStage.addAction(
      new CodeStarConnectionsSourceAction({
        actionName: "GitHub_Source",
        owner: "chasegarner",
        repo: "postdaddy-configuration",
        output: sourceOutput,
        connectionArn:
          "arn:aws:codestar-connections:us-west-2:257527685719:connection/ba74fe62-7664-499a-8a45-4f36fb0e7594",
      })
    );

    const buildProject = new PipelineProject(this, "ConfigBuildProject", {
      buildSpec: BuildSpec.fromObject({
        phases: {
          build: {
            commands: ["python merge.py config"],
          },
        },
      }),
    });

    const buildStage = pipeline.addStage({ stageName: "Build" });
    buildStage.addAction(
      new CodeBuildAction({
        input: sourceOutput,
        project: buildProject,
        actionName: "BuildConfig",
      })
    );

    // const deployStage = pipeline.addStage({stageName: "Deploy"})

    const actionDeclarationProperty: CfnPipeline.ActionDeclarationProperty = {
      actionTypeId: {
        category: "Deploy",
        owner: "AWS",
        provider: "AppConfig",
        version: "1",
      },
      name: "ServerlessAppConfigDeploy",

      // the properties below are optional
      configuration: {
        Application: props.appConfigStack.application.ref,
        Environment: props.appConfigStack.configEnvironment.ref,
        ConfigurationProfile: props.appConfigStack.configEnvironment.ref,
        InputArtifactConfigurationPath: "config.json",
        DeploymentStrategy: props.appConfigStack.deploymentStrategy.ref,
      },
      inputArtifacts: [
        {
          name: "name",
        },
      ],
      namespace: "namespace",
      outputArtifacts: [
        {
          name: "name",
        },
      ],
    };

    const cfnPipeline = pipeline.node.defaultChild as CfnPipeline;

    const deployStage: CfnPipeline.StageDeclarationProperty = {
      name: "Deploy",
      actions: [actionDeclarationProperty],
    };

    cfnPipeline.stages = [...(cfnPipeline.stages as any), deployStage];
  }
}
