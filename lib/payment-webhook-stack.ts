import { HttpApi } from "@aws-cdk/aws-apigatewayv2-alpha";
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

interface PaymentServiceStackProps extends StackProps {
  stage: StageName;
  subscriptionsTable: ITable;
  lemonsqueezySecret: ISecret;
  hooksApi: HttpApi;
  eventsQueue: IQueue;
  eventTable: ITable;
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

    const paymentWebhookProcessorLambda = new DockerImageFunction(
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
        logGroupName: `/aws/lambda/${paymentWebhookProcessorLambda.functionName}`,
        retention: RetentionDays.INFINITE,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      },
    );

    paymentWebhookProcessorLambda.role?.attachInlinePolicy(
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

    props.lemonsqueezySecret.grantRead(paymentWebhookProcessorLambda);

    props.eventsQueue.grantSendMessages(paymentWebhookProcessorLambda);

    props.subscriptionsTable.grant(
      paymentWebhookProcessorLambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    const sqsEventSource = new SqsEventSource(paymentWebhooksQueue, {
      reportBatchItemFailures: true,
      batchSize: 2,
    });
    paymentWebhookProcessorLambda.addEventSource(sqsEventSource);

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
