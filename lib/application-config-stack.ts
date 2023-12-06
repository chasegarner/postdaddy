import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Function,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import path = require("path");
import { StageName, getEffectiveStageName } from "./types";
import {
  Effect,
  Policy,
  PolicyStatement,
  Role,
  ServicePrincipal,
} from "aws-cdk-lib/aws-iam";
import { addLemonsqueezyAlarms } from "./alarms/lemonsqueezy";
interface ApplicationConfigStackProps extends StackProps {
  pipelineName: string;
  lemonsqueezySecret: ISecret;
  subscriptionTable: Table;
  alarmTopic: ITopic;
  stage: StageName;
}

export class ApplicationConfigStack extends Stack {
  validationLambda: Function;
  constructor(
    scope: Construct,
    id: string,
    props: ApplicationConfigStackProps,
  ) {
    super(scope, id, props);

    const serviceName = "AppConfigValidator";

    this.validationLambda = new DockerImageFunction(
      this,
      "AppConfigValidationLambda",
      {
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
          AWS_EMF_SERVICE_NAME: serviceName,
        },
        timeout: Duration.seconds(30),
        logFormat: "JSON",
      },
    );
    const logGroup = new LogGroup(this, "AppConfigValidationLambdaLogGroup", {
      logGroupName: `/aws/lambda/${this.validationLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    new Alarm(this, "AppConfigValidationErrorAlarm", {
      metric: this.validationLambda.metricErrors({
        period: Duration.minutes(1),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The application configuration validator lambda failed.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    props.lemonsqueezySecret.grantRead(this.validationLambda);
    props.subscriptionTable.grant(
      this.validationLambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:BatchGetItem",
    );

    const codeBuildLambdaRole = new Role(this, "CodeBuildLambdaRole", {
      assumedBy: new ServicePrincipal("codebuild.amazonaws.com"),
    });

    this.validationLambda.grantInvoke(codeBuildLambdaRole);

    this.validationLambda.role?.attachInlinePolicy(
      new Policy(this, "ConfigValidatorLambdaPolicy", {
        statements: [
          new PolicyStatement({
            actions: ["s3:ListBucket", "s3:GetObject", "s3:GetObjectVersion"],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: [
              "codepipeline:PutJobSuccessResult",
              "codepipeline:PutJobFailureResult",
            ],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );
    if (props.stage === "prod") {
      addLemonsqueezyAlarms(this, alarmAction, serviceName, logGroup);
    }
  }
}
