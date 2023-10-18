import { HttpApi, HttpNoneAuthorizer } from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  AttributeType,
  BillingMode,
  ITable,
  Table,
} from "aws-cdk-lib/aws-dynamodb";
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

interface PaymentServiceStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  subscriptionsTable: Table;
  userPoolId: string;
  userPoolArn: string;
  stripeSecret: ISecret;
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

    const paymentIdTableName = "StripeTemporaryPaymentIdTable";

    const stripeEventDlq = new Queue(this, "StripeEventsDLQ", {
      fifo: true,
    });
    const stripeEventsQueue = new Queue(this, "StripeEventsQueue", {
      deadLetterQueue: {
        queue: stripeEventDlq,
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
        DOMAIN_NAME: props.webDomainName,
        TEMP_PAYMENT_TABLE_NAME: paymentIdTableName,
        STRIPE_EVENT_QUEUE_URL: stripeEventsQueue.queueUrl,
        USER_POOL_ID: props.userPoolId,
        STRIPE_SECRET_NAME: props.stripeSecret.secretName,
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
            actions: ["secretsmanager:GetSecretValue"],
            resources: [
              "arn:aws:secretsmanager:us-west-2:030855387310:secret:Stripe-Q6NuiC",
            ],
            effect: Effect.ALLOW,
          }),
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
    );

    props.churnTable.grant(
      lambda,
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query",
    );

    props.usersTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");

    props.stripeSecret.grantRead(lambda);
    stripeEventsQueue.grantSendMessages(lambda);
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

    const stripeListenerLambdaIntegration = new HttpLambdaIntegration(
      "StripeListenerLambdaIntegration",
      lambda,
    );

    props.hooksApi.addRoutes({
      path: "/stripe",
      integration: stripeListenerLambdaIntegration,
      methods: [HttpMethod.POST],
    });

    const stripeTempPaymentTable = new Table(this, "StripeTemporaryPayment", {
      tableName: paymentIdTableName,
      partitionKey: {
        name: "client_reference_id",
        type: AttributeType.STRING,
      },
      timeToLiveAttribute: "ttl",
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    stripeTempPaymentTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    props.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    const stripeEventHandlerLambda = new DockerImageFunction(
      this,
      "StripeEventHandlerLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["payment.listener.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          POST_QUEUE_URL: stripeEventsQueue.queueUrl,
          STRIPE_SECRET_NAME: props.stripeSecret.secretName,
          SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
          EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
          EVENT_TABLE_NAME: props.eventTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "PaymentsListener",
        },
        timeout: Duration.seconds(20),
        tracing: Tracing.ACTIVE,
      },
    );
    this.listenerServiceLogGroup = new LogGroup(
      this,
      "StripeEventHandlerLambdaLogGroup",
      {
        logGroupName: `/aws/lambda/${stripeEventHandlerLambda.functionName}`,
        retention: RetentionDays.INFINITE,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      },
    );

    stripeEventHandlerLambda.role?.attachInlinePolicy(
      new Policy(this, "StripeEventHandlerLambdaInlinePolicy", {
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

    props.stripeSecret.grantRead(stripeEventHandlerLambda);

    props.eventsQueue.grantSendMessages(stripeEventHandlerLambda);

    props.subscriptionsTable.grant(
      stripeEventHandlerLambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    const sqsEventSource = new SqsEventSource(stripeEventsQueue, {
      reportBatchItemFailures: true,
      batchSize: 2,
    });
    stripeEventHandlerLambda.addEventSource(sqsEventSource);

    stripeEventsQueue.grantConsumeMessages(stripeEventHandlerLambda);
  }
}
