import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import { AttributeType, BillingMode, Table } from "aws-cdk-lib/aws-dynamodb";
import { HttpMethod } from "aws-cdk-lib/aws-events";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import {
  ARecord,
  IAliasRecordTarget,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface PaymentServiceStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  certificate: Certificate;
  hostedZone: IHostedZone;
  subscriptionsTable: Table;
  userPoolId: string;
  stripeSecret: ISecret;
}

export class PaymentServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: PaymentServiceStackProps) {
    super(scope, id, props);

    const paymentIdTableName = "StripeTemporaryPaymentIdTable";

    const stripeEventDlq = new Queue(this, "StripeEventDLQ", {
      fifo: true,
    });
    const stripeEventsQueue = new Queue(this, "StripeeventsQueue", {
      deadLetterQueue: {
        queue: stripeEventDlq,
        maxReceiveCount: 3,
      },
      fifo: true,
    });

    const lambda = new DockerImageFunction(this, "PaymentServiceLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["payment.api.handler"],
        }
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
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });
    new LogGroup(this, "PaymentServiceLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    lambda.role?.attachInlinePolicy(
      new Policy(this, "PaymentLambdaPolicy", {
        statements: [
          // new PolicyStatement({
          //   actions: [
          //     "cognito-idp:GetUser",
          //     "cognito-idp:UpdateUserAttributes",
          //   ],
          //   resources: [props.userPoolArn],
          //   effect: Effect.ALLOW,
          // }),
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
        ],
      })
    );

    props.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem"
    );

    props.stripeSecret.grantRead(lambda);
    stripeEventsQueue.grantSendMessages(lambda);

    const debugOrigins =
      props.stage === "dev"
        ? [
            "http://postdaddy.internal:8080",
            "http://app.postdaddy.internal:8081",
          ]
        : [];

    const lambdaIntegration = new HttpLambdaIntegration(
      "PaymentsLambdaApiIntegration",
      lambda
    );

    const domainName = new DomainName(this, "ApiDomainName", {
      domainName: `payments.${props.webDomainName}`,
      certificate: props.certificate,
    });

    const api = new HttpApi(this, "PaymentsApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-csrf",
          "x-id",
        ],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.PUT,
        ],
        allowOrigins: [
          `https://app.${props.webDomainName}`,
          `https://${props.webDomainName}`,
          ...debugOrigins,
        ],
        allowCredentials: true,
      },
      defaultIntegration: lambdaIntegration,
      defaultDomainMapping: {
        domainName,
        mappingKey: "v1",
      },
    });

    api.addRoutes({
      path: "/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.OPTIONS],
      authorizer: new HttpNoneAuthorizer(),
    });

    const apiDomainRecordTarget: IAliasRecordTarget = {
      bind: (one, two) => {
        return {
          hostedZoneId: domainName.regionalHostedZoneId,
          dnsName: domainName.regionalDomainName,
        };
      },
    };

    // Must also add an A alias record pointing to API endpoint
    new ARecord(this, "PaymentsARecord", {
      target: RecordTarget.fromAlias(apiDomainRecordTarget),
      recordName: `payments.${props.webDomainName}`,
      zone: props.hostedZone,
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
    });

    stripeTempPaymentTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    props.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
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
          }
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          POST_QUEUE_URL: stripeEventsQueue.queueUrl,
          STRIPE_SECRET_NAME: props.stripeSecret.secretName,
          SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
        },
        timeout: Duration.seconds(20),
        tracing: Tracing.ACTIVE,
      }
    );
    new LogGroup(this, "StripeEventHandlerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${stripeEventHandlerLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.stripeSecret.grantRead(stripeEventHandlerLambda);

    props.subscriptionsTable.grant(
      stripeEventHandlerLambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    const sqsEventSource = new SqsEventSource(stripeEventsQueue, {
      reportBatchItemFailures: true,
    });
    stripeEventHandlerLambda.addEventSource(sqsEventSource);

    stripeEventsQueue.grantConsumeMessages(stripeEventHandlerLambda);
  }
}
