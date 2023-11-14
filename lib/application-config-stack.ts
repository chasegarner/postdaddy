import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  CfnApplication,
  CfnConfigurationProfile,
  CfnDeploymentStrategy,
  CfnEnvironment,
} from "aws-cdk-lib/aws-appconfig";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import { ServicePrincipal } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Permission,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import path = require("path");
import { StageName, getEffectiveStageName } from "./types";

interface ApplicationConfigStackProps extends StackProps {
  pipelineName: string;
  lemonsqueezySecret: ISecret;
  subscriptionTable: Table;
  alarmTopic: ITopic;
  stage: StageName;
}

export class ApplicationConfigStack extends Stack {
  application: CfnApplication;
  configEnvironment: CfnEnvironment;
  profile: CfnConfigurationProfile;
  deploymentStrategy: CfnDeploymentStrategy;
  constructor(
    scope: Construct,
    id: string,
    props: ApplicationConfigStackProps,
  ) {
    super(scope, id, props);

    this.application = new CfnApplication(this, "AppConfigApplication", {
      name: "PostDaddy",
      description:
        "Dynamic application config for all PostDaddy microservices.",
    });

    this.configEnvironment = new CfnEnvironment(this, "AppConfigEnvironment", {
      name: "Main",
      applicationId: this.application.ref,
    });

    const lambda = new DockerImageFunction(this, "AppConfigValidationLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["config.validator.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        EFFECTIVE_STAGE: getEffectiveStageName(props.stage),
        LEMONSQUEEZY_SECRET_NAME: props.lemonsqueezySecret.secretName,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionTable.tableName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "AppConfigValidator",
      },
      timeout: Duration.seconds(30),
    });
    new LogGroup(this, "AppConfigValidationLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    new Alarm(this, "AppConfigValidationErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(1),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The application configuration validator lambda failed to validate the new configuration.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    props.lemonsqueezySecret.grantRead(lambda);
    props.subscriptionTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:BatchGetItem",
    );

    const permission: Permission = {
      action: "lambda:InvokeFunction",
      principal: new ServicePrincipal("appconfig.amazonaws.com"),
    };

    lambda.addPermission("AppConfigInvokePermission", permission);

    this.profile = new CfnConfigurationProfile(this, "AppConfigConfigProfile", {
      name: "MainConfig",
      description: "The profile for the complete application config.",
      applicationId: this.application.ref,
      locationUri: `codepipeline://${props.pipelineName}`,
      validators: [{ type: "LAMBDA", content: lambda.functionArn }],
    });

    this.deploymentStrategy = new CfnDeploymentStrategy(
      this,
      "AppConfigDeploymentStrategy",
      {
        deploymentDurationInMinutes: 0,
        name: "Custom.Immediate",
        finalBakeTimeInMinutes: 5,
        growthFactor: 100,
        growthType: "LINEAR",
        replicateTo: "NONE",
      },
    );
  }
}
