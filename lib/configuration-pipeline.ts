import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Artifacts, BuildSpec, Project } from "aws-cdk-lib/aws-codebuild";
import { CfnPipeline } from "aws-cdk-lib/aws-codepipeline";
import {
  ManagedPolicy,
  PolicyDocument,
  Role,
  ServicePrincipal,
} from "aws-cdk-lib/aws-iam";
import { Bucket } from "aws-cdk-lib/aws-s3";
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

    const pipelineArtifact = new Bucket(
      this,
      "ServerlessAppConfigPipelineArtifact",
      {
        autoDeleteObjects: true,
        removalPolicy: RemovalPolicy.DESTROY,
      }
    );

    const sourceAction: CfnPipeline.ActionDeclarationProperty = {
      actionTypeId: {
        category: "Source",
        owner: "AWS",
        provider: "CodeStarSourceConnection",
        version: "1",
      },
      name: "AppConfigSourceAction",
      configuration: {
        ConnectionArn:
          "arn:aws:codestar-connections:us-west-2:030855387310:connection/fad90231-da08-46ac-b470-3b52f5061efc",
        FullRepositoryId: "chasegarner/postdaddy-configuration",
        BranchName: "master",
        DetectChanges: true,
      },
      outputArtifacts: [
        {
          name: "SourceArtifact",
        },
      ],
      runOrder: 1,
    };

    const sourceStage: CfnPipeline.StageDeclarationProperty = {
      name: "Source",
      actions: [sourceAction],
    };

    const buildProject = new Project(this, "ConfigBuildProject", {
      buildSpec: BuildSpec.fromObject({
        version: 0.2,
        artifacts: {
          files: "**/*",
        },
        phases: {
          build: {
            commands: ["python merge.py config"],
          },
        },
      }),
      artifacts: Artifacts.s3({
        bucket: pipelineArtifact,
        identifier: "BuildArtifact",
      }),
    });

    pipelineArtifact.grantRead(buildProject);

    const buildAction: CfnPipeline.ActionDeclarationProperty = {
      actionTypeId: {
        category: "Build",
        owner: "AWS",
        provider: "CodeBuild",
        version: "1",
      },
      name: "AppConfigBuildAction",
      configuration: {
        ProjectName: buildProject.projectName,
        PrimarySource: "SourceArtifact",
      },
      outputArtifacts: [
        {
          name: "BuildArtifact",
        },
      ],
      inputArtifacts: [
        {
          name: "SourceArtifact",
        },
      ],
      runOrder: 2,
    };

    const buildStage: CfnPipeline.StageDeclarationProperty = {
      name: "Build",
      actions: [buildAction],
    };

    const actionDeclarationProperty: CfnPipeline.ActionDeclarationProperty = {
      actionTypeId: {
        category: "Deploy",
        owner: "AWS",
        provider: "AppConfig",
        version: "1",
      },
      name: "ServerlessAppConfigDeploy",
      inputArtifacts: [
        {
          name: "BuildArtifact",
        },
      ],
      configuration: {
        Application: props.appConfigStack.application.ref,
        Environment: props.appConfigStack.configEnvironment.ref,
        ConfigurationProfile: props.appConfigStack.profile.ref,
        InputArtifactConfigurationPath: "full-config.json",
        DeploymentStrategy: props.appConfigStack.deploymentStrategy.ref,
      },
    };

    const deployStage: CfnPipeline.StageDeclarationProperty = {
      name: "Deploy",
      actions: [actionDeclarationProperty],
    };

    const document = PolicyDocument.fromJson({
      Statement: [
        {
          Action: ["iam:PassRole"],
          Resource: "*",
          Effect: "Allow",
          Condition: {
            StringEqualsIfExists: {
              "iam:PassedToService": [
                "cloudformation.amazonaws.com",
                "elasticbeanstalk.amazonaws.com",
                "ec2.amazonaws.com",
                "ecs-tasks.amazonaws.com",
              ],
            },
          },
        },
        {
          Action: [
            "codecommit:CancelUploadArchive",
            "codecommit:GetBranch",
            "codecommit:GetCommit",
            "codecommit:GetRepository",
            "codecommit:GetUploadArchiveStatus",
            "codecommit:UploadArchive",
          ],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Action: [
            "codedeploy:CreateDeployment",
            "codedeploy:GetApplication",
            "codedeploy:GetApplicationRevision",
            "codedeploy:GetDeployment",
            "codedeploy:GetDeploymentConfig",
            "codedeploy:RegisterApplicationRevision",
          ],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Action: ["codestar-connections:UseConnection"],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Action: [
            "elasticbeanstalk:*",
            "ec2:*",
            "elasticloadbalancing:*",
            "autoscaling:*",
            "cloudwatch:*",
            "s3:*",
            "sns:*",
            "cloudformation:*",
            "rds:*",
            "sqs:*",
            "ecs:*",
          ],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Action: ["lambda:InvokeFunction", "lambda:ListFunctions"],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Action: [
            "opsworks:CreateDeployment",
            "opsworks:DescribeApps",
            "opsworks:DescribeCommands",
            "opsworks:DescribeDeployments",
            "opsworks:DescribeInstances",
            "opsworks:DescribeStacks",
            "opsworks:UpdateApp",
            "opsworks:UpdateStack",
          ],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Action: [
            "cloudformation:CreateStack",
            "cloudformation:DeleteStack",
            "cloudformation:DescribeStacks",
            "cloudformation:UpdateStack",
            "cloudformation:CreateChangeSet",
            "cloudformation:DeleteChangeSet",
            "cloudformation:DescribeChangeSet",
            "cloudformation:ExecuteChangeSet",
            "cloudformation:SetStackPolicy",
            "cloudformation:ValidateTemplate",
          ],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Action: [
            "codebuild:BatchGetBuilds",
            "codebuild:StartBuild",
            "codebuild:BatchGetBuildBatches",
            "codebuild:StartBuildBatch",
          ],
          Resource: "*",
          Effect: "Allow",
        },
        {
          Effect: "Allow",
          Action: [
            "devicefarm:ListProjects",
            "devicefarm:ListDevicePools",
            "devicefarm:GetRun",
            "devicefarm:GetUpload",
            "devicefarm:CreateUpload",
            "devicefarm:ScheduleRun",
          ],
          Resource: "*",
        },
        {
          Effect: "Allow",
          Action: [
            "servicecatalog:ListProvisioningArtifacts",
            "servicecatalog:CreateProvisioningArtifact",
            "servicecatalog:DescribeProvisioningArtifact",
            "servicecatalog:DeleteProvisioningArtifact",
            "servicecatalog:UpdateProduct",
          ],
          Resource: "*",
        },
        {
          Effect: "Allow",
          Action: ["cloudformation:ValidateTemplate"],
          Resource: "*",
        },
        {
          Effect: "Allow",
          Action: ["ecr:DescribeImages"],
          Resource: "*",
        },
        {
          Effect: "Allow",
          Action: [
            "states:DescribeExecution",
            "states:DescribeStateMachine",
            "states:StartExecution",
          ],
          Resource: "*",
        },
        {
          Effect: "Allow",
          Action: [
            "appconfig:StartDeployment",
            "appconfig:StopDeployment",
            "appconfig:GetDeployment",
          ],
          Resource: "*",
        },
      ],
      Version: "2012-10-17",
    });

    const policy = new ManagedPolicy(this, "AppConfigPipelineServicePolicy", {
      document,
    });

    const role = new Role(this, "AppConfigPipelineRole", {
      assumedBy: new ServicePrincipal("codepipeline.amazonaws.com"),
      managedPolicies: [policy],
    });

    const pipeline = new CfnPipeline(this, "AgentConfigPipeline", {
      name: "AgentConfigurationPipeline",
      artifactStore: {
        location: pipelineArtifact.bucketName,
        type: "S3",
      },
      roleArn: role.roleArn,
      stages: [sourceStage, buildStage, deployStage],
    });
  }
}
