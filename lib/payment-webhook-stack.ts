import { HttpApi } from "aws-cdk-lib/aws-apigatewayv2";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { ITable } from "aws-cdk-lib/aws-dynamodb";
import { HttpMethod } from "aws-cdk-lib/aws-events";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { ILogGroup, LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { SqsSendMessageIntegration } from "./sqs-http-integration";
import { StageName } from "./types";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { IBucket } from "aws-cdk-lib/aws-s3";

interface PaymentServiceStackProps extends StackProps {
  stage: StageName;
  subscriptionsTable: ITable;
  lemonsqueezySecret: ISecret;
  hooksApi: HttpApi;
  eventsQueue: IQueue;
  eventTable: ITable;
  alarmTopic: ITopic;
  appConfigBucket: IBucket;
}

export class PaymentWebhookStack extends Stack {
  listenerServiceLogGroup: ILogGroup;
  constructor(scope: Construct, id: string, props: PaymentServiceStackProps) {
    super(scope, id, props);

    const paymentWebhooksDlq = new Queue(this, "PaymentWebhooksDlq", {});
    const paymentWebhooksQueue = new Queue(this, "PaymentWebhooksQueue", {
      deadLetterQueue: {
        queue: paymentWebhooksDlq,
        maxReceiveCount: 3,
      },
      visibilityTimeout: Duration.minutes(1),
    });

    const lambda = new DockerImageFunction(
      this,
      "PaymentWebhookProcessorLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["payment.lemonsqueezy.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          POST_QUEUE_URL: paymentWebhooksQueue.queueUrl,
          LEMONSQUEEZY_SECRET_NAME: props.lemonsqueezySecret.secretName,
          SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
          EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
          EVENT_TABLE_NAME: props.eventTable.tableName,
          APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "PaymentWebhookProcessor",
        },
        timeout: Duration.seconds(20),
        tracing: Tracing.ACTIVE,
      },
    );
    this.listenerServiceLogGroup = new LogGroup(
      this,
      "PaymentWebhookProcessorLambdaLogGroup",
      {
        logGroupName: `/aws/lambda/${lambda.functionName}`,
        retention: RetentionDays.INFINITE,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      },
    );

    lambda.role?.attachInlinePolicy(
      new Policy(this, "PaymentWebhookProcessorLambdaInlinePolicy", {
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

    props.lemonsqueezySecret.grantRead(lambda);

    props.eventsQueue.grantSendMessages(lambda);

    props.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    props.appConfigBucket.grantRead(lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

    new Alarm(this, "MainApiErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The PaymentListenerService is experiencing errors.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "MainApiThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The PaymentListenerService is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "PaymentListenerFailureDlqAlarm", {
      metric: paymentWebhooksDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "PaymentListenerService event failed. Posted in DLQ for examination.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    const sqsEventSource = new SqsEventSource(paymentWebhooksQueue, {
      reportBatchItemFailures: true,
      batchSize: 2,
    });
    lambda.addEventSource(sqsEventSource);

    props.hooksApi.addRoutes({
      path: "/payments",
      integration: new SqsSendMessageIntegration(
        this,
        "PaymentQueueLambdaIntegration",
        {
          queue: paymentWebhooksQueue,
          messageAttributeMapping: {
            Signature: {
              DataType: "String",
              StringValue: "${request.header.X-Signature}",
            },
            EventName: {
              DataType: "String",
              StringValue: "${request.header.X-Event-Name}",
            },
          },
        },
      ),
      methods: [HttpMethod.POST],
    });
  }
}
