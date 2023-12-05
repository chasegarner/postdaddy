import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Artifacts, BuildSpec, Project } from "aws-cdk-lib/aws-codebuild";
import { CfnPipeline } from "aws-cdk-lib/aws-codepipeline";
import {
  ManagedPolicy,
  PolicyDocument,
  Role,
  ServicePrincipal,
} from "aws-cdk-lib/aws-iam";
import { Bucket, IBucket } from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";
import { StageName } from "./types";
import { IFunction } from "aws-cdk-lib/aws-lambda";

interface ConfigurationPipelineStackProps extends StackProps {
  pipelineName: string;
  stage: StageName;
  codestarRoleArn: string;
  validationLambda: IFunction;
  applicationConfigurationBucket: IBucket;
}

export class ConfigurationPipelineStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: ConfigurationPipelineStackProps,
  ) {
    super(scope, id, props);

    const pipelineArtifact = new Bucket(
      this,
      "ServerlessAppConfigPipelineArtifact",
      {
        autoDeleteObjects: true,
        removalPolicy: RemovalPolicy.DESTROY,
      },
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
        ConnectionArn: props.codestarRoleArn,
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

    const lambdaInvokeAction: CfnPipeline.ActionDeclarationProperty = {
      actionTypeId: {
        category: "Invoke",
        owner: "AWS",
        provider: "Lambda",
        version: "1",
      },
      name: "InvokeValidationLambda",
      configuration: {
        FunctionName: props.validationLambda.functionName,
      },
      inputArtifacts: [
        {
          name: "BuildArtifact",
        },
      ],
      outputArtifacts: [],
      runOrder: 3,
    };

    const validationStage: CfnPipeline.StageDeclarationProperty = {
      name: "Validation",
      actions: [lambdaInvokeAction],
    };

    const deployAction: CfnPipeline.ActionDeclarationProperty = {
      actionTypeId: {
        category: "Deploy",
        owner: "AWS",
        provider: "S3",
        version: "1",
      },
      name: "S3DeployAction",
      configuration: {
        BucketName: props.applicationConfigurationBucket.bucketName,
        Extract: true,
      },
      inputArtifacts: [
        {
          name: "BuildArtifact",
        },
      ],
    };

    const deployStage: CfnPipeline.StageDeclarationProperty = {
      name: "Deploy",
      actions: [deployAction],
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

    const pipeline = new CfnPipeline(this, "ApplicationConfigurationPipeline", {
      name: props.pipelineName,
      artifactStore: {
        location: pipelineArtifact.bucketName,
        type: "S3",
      },
      roleArn: role.roleArn,
      stages: [sourceStage, buildStage, validationStage, deployStage],
    });
  }
}
