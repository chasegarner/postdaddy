import { HttpApi, HttpNoneAuthorizer } from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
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
import { StageName, getEffectiveStageName } from "./types";

interface PaymentServiceStackProps extends StackProps {
  stage: StageName;
  webDomainName: string;
  subscriptionsTable: ITable;
  userPoolId: string;
  userPoolArn: string;
  lemonsqueezySecret: ISecret;
  mainApi: HttpApi;
  hooksApi: HttpApi;
  usersTable: ITable;
  churnTable: ITable;
  eventsQueue: IQueue;
  eventTable: ITable;
}

export class PaymentServiceStack extends Stack {
  apiServiceLogGroup: ILogGroup;
  listenerServiceLogGroup: ILogGroup;
  constructor(scope: Construct, id: string, props: PaymentServiceStackProps) {
    super(scope, id, props);

    const paymentWebhooksDlq = new Queue(this, "PaymentWebhooksDlq", {
      fifo: true,
    });
    const paymentWebhooksQueue = new Queue(this, "PaymentWebhooksQueue", {
      deadLetterQueue: {
        queue: paymentWebhooksDlq,
        maxReceiveCount: 3,
      },
      visibilityTimeout: Duration.minutes(1),
      fifo: true,
    });

    const lambda = new DockerImageFunction(this, "PaymentServiceLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["payment.api.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        EFFECTIVE_STAGE: getEffectiveStageName(props.stage),
        DOMAIN_NAME: props.webDomainName,
        PAYMENT_WEBHOOKS_QUEUE_URL: paymentWebhooksQueue.queueUrl,
        USER_POOL_ID: props.userPoolId,
        LEMONSQUEEZY_SECRET_NAME: props.lemonsqueezySecret.secretName,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
        USERS_TABLE_NAME: props.usersTable.tableName,
        CHURN_TABLE_NAME: props.churnTable.tableName,
        EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "PaymentsApi",
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });
    this.apiServiceLogGroup = new LogGroup(
      this,
      "PaymentServiceLambdaLogGroup",
      {
        logGroupName: `/aws/lambda/${lambda.functionName}`,
        retention: RetentionDays.THREE_MONTHS,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      },
    );

    const latest = lambda.addAlias("Live");

    // Enable for performance later?
    // if (props.stage === "prod") {
    //   const autoScaling = latest.addAutoScaling({
    //     maxCapacity: 5,
    //   });

    //   autoScaling.scaleOnUtilization({
    //     utilizationTarget: 0.7,
    //   });
    // }

    lambda.role?.attachInlinePolicy(
      new Policy(this, "PaymentLambdaPolicy", {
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
          new PolicyStatement({
            actions: ["cognito-idp:AdminGetUser"],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: ["ses:SendEmail"],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    props.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:BatchGetItem",
    );

    props.churnTable.grant(
      lambda,
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query",
    );

    props.usersTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");

    props.lemonsqueezySecret.grantRead(lambda);
    paymentWebhooksQueue.grantSendMessages(lambda);
    props.eventsQueue.grantSendMessages(lambda);

    const subscriptionRoutesLambdaIntegration = new HttpLambdaIntegration(
      "SubscriptionRoutesIntegration",
      props.stage === "prod" ? latest : lambda,
    );

    props.mainApi.addRoutes({
      path: "/subscription/{proxy+}",
      integration: subscriptionRoutesLambdaIntegration,
      methods: [
        HttpMethod.DELETE,
        HttpMethod.GET,
        HttpMethod.POST,
        HttpMethod.PUT,
      ],
    });

    props.mainApi.addRoutes({
      path: "/public/subscription/{proxy+}",
      integration: subscriptionRoutesLambdaIntegration,
      methods: [HttpMethod.GET],
      authorizer: new HttpNoneAuthorizer(),
    });

    props.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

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
            EventType: {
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
