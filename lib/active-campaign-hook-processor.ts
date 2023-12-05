import { HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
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
import { ITopic } from "aws-cdk-lib/aws-sns";
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { SqsSendMessageIntegration } from "./sqs-http-integration";
import { StageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";

interface Props extends StackProps {
  api: HttpApi;
  stage: StageName;
  alarmTopic: ITopic;
  userPoolId: string;
  webDomainName: string;
  subscriptionTable: Table;
  usersTable: Table;
  eventsQueue: IQueue;
  eventTable: ITable;
  appConfigBucket: IBucket;
}

export class ActiveCampaignHookProcessorStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(
      this,
      "ActiveCampaignHookProcessorLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["hooks.active_campaign.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          USERS_TABLE_NAME: props.usersTable.tableName,
          APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "ActiveCampaignHookProcessor",
        },
        // TODO (PD-14): Optimize this based on P95 runtime
        timeout: Duration.seconds(20),
        tracing: Tracing.ACTIVE,
      },
    );
    new LogGroup(this, "ActiveCampaignHookProcessorLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.appConfigBucket.grantRead(lambda);

    lambda.role?.attachInlinePolicy(
      new Policy(this, "ActiveCampaignHookProcessorPolicy", {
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

    const activeCampaignHookDlq = new Queue(this, "ActiveCampaignHookDlq");
    const activeCampaignHookQueue = new Queue(this, "ActiveCampaignHookQueue", {
      // The visibility timeout doesn't need to be six times the lambda timeout since all operations are idempotent.
      visibilityTimeout: Duration.seconds(40),
      deadLetterQueue: {
        queue: activeCampaignHookDlq,
        maxReceiveCount: 3,
      },
    });

    const sqsEventSource = new SqsEventSource(activeCampaignHookQueue, {
      reportBatchItemFailures: true,
      batchSize: 5,
    });
    lambda.addEventSource(sqsEventSource);

    props.api.addRoutes({
      path: "/ac/{proxy+}",
      integration: new SqsSendMessageIntegration(
        this,
        "ActiveCampaignQueueIntegration",
        {
          queue: activeCampaignHookQueue,
          messageAttributeMapping: {
            Path: {
              DataType: "String",
              StringValue: "${context.path}",
            },
          },
        },
      ),
      methods: [HttpMethod.POST],
    });

    props.eventsQueue.grantSendMessages(lambda);

    props.usersTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
    );

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

    new Alarm(this, "ActiveCampaignHookErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The ActiveCampaign hook processing lambda failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "ActiveCampaignHookThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The ActiveCampaign hook processing lambda is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "ActiveCampaignHookProcessorFailureDlqAlarm", {
      metric: activeCampaignHookDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "ActiveCampaignHookProcessor event failed. Posted in DLQ for examination.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
