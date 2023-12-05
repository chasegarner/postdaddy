import { HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { Duration, RemovalPolicy, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { SqsSendMessageIntegration } from "./sqs-http-integration";
import { StageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";

interface UcHookServiceStackProps extends StackProps {
  api: HttpApi;
  stage: StageName;
  alarmTopic: ITopic;
  userPoolId: string;
  contentFilesystemTable: Table;
  ucSecret: ISecret;
  webDomainName: string;
  usageTrackingTable: Table;
  subscriptionTable: Table;
  usersTable: Table;
  eventsQueue: IQueue;
  eventTable: ITable;
  appConfigBucket: IBucket;
}

export class UcHookServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: UcHookServiceStackProps) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "UcHookListenerLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["hooks.uploadcare.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        UC_SECRET_NAME: props.ucSecret.secretName,
        CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        DOMAIN_NAME: props.webDomainName,
        USAGE_TABLE_NAME: props.usageTrackingTable.tableName,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionTable.tableName,
        USERS_TABLE_NAME: props.usersTable.tableName,
        EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "UploadcareListener",
      },
      // TODO (PD-14): Optimize this based on P95 runtime
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });
    new LogGroup(this, "UcHookListenerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    lambda.role?.attachInlinePolicy(
      new Policy(this, "ReadUserPoolPolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "appconfig:GetConfiguration",
              "appconfig:StartConfigurationSession",
              "appconfig:GetLatestConfiguration",
            ],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    const ucHookDlq = new Queue(this, "UcHookDlq");
    const ucHookQueue = new Queue(this, "UcHookQueue", {
      // The visibility timeout doesn't need to be six times the lambda timeout since the add file operation is idempotent.
      visibilityTimeout: Duration.seconds(40),
      deadLetterQueue: {
        queue: ucHookDlq,
        maxReceiveCount: 3,
      },
    });

    const sqsEventSource = new SqsEventSource(ucHookQueue, {
      reportBatchItemFailures: true,
      batchSize: 5,
    });
    lambda.addEventSource(sqsEventSource);

    props.api.addRoutes({
      path: "/content/{proxy+}",
      integration: new SqsSendMessageIntegration(this, "UcQueueIntegration", {
        queue: ucHookQueue,
        messageAttributeMapping: {
          UserAgent: {
            DataType: "String",
            StringValue: "${request.header.user-agent}",
          },
          Signature: {
            DataType: "String",
            StringValue: "${request.header.X-Uc-Signature}",
          },
        },
      }),
      methods: [HttpMethod.POST],
    });

    props.contentFilesystemTable.grant(
      lambda,
      "dynamodb:BatchWriteItem",
      "dynamodb:PutItem",
      "dynamodb:TransactWriteItems",
    );

    props.eventsQueue.grantSendMessages(lambda);

    props.usageTrackingTable.grant(lambda, "dynamodb:GetItem");
    props.subscriptionTable.grant(lambda, "dynamodb:GetItem");
    props.usersTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");

    props.ucSecret.grantRead(lambda);

    props.appConfigBucket.grantRead(lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

    new Alarm(this, "UcHookErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Uploadcare hook lambda failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "UcHookThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Uploadcare hook lambda is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "UploadcareHookProcessorFailureDlqAlarm", {
      metric: ucHookDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "UploadcareHookProcessor event failed. Posted in DLQ for examination.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
