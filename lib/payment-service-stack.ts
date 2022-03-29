import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  AttributeType,
  BillingMode,
  StreamViewType,
  Table,
} from "aws-cdk-lib/aws-dynamodb";
import { HttpMethod } from "aws-cdk-lib/aws-events";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import {
  ARecord,
  IAliasRecordTarget,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface PaymentServiceStackProps extends StackProps {
  stage: string;
  domainName: string;
  certificate: Certificate;
  hostedZone: IHostedZone;
}

export class PaymentServiceStack extends Stack {
  subscriptionsTable: Table;

  constructor(scope: Construct, id: string, props: PaymentServiceStackProps) {
    super(scope, id, props);

    const appId = "schedule-for-reddit";
    const paymentIdTableName = "StripeTemporaryPaymentIdTable";

    const stripeEventDlq = new Queue(this, "StripeEventDLQ");
    const stripeEventQueue = new Queue(this, "StripeEventQueue", {
      deadLetterQueue: {
        queue: stripeEventDlq,
        maxReceiveCount: 3,
      },
    });

    const lambda = new DockerImageFunction(this, "PaymentServiceStackLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.payment_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        APP_ID: appId,
        DOMAIN_NAME: props.domainName,
        TEMP_PAYMENT_TABLE_NAME: paymentIdTableName,
        STRIPE_EVENT_QUEUE_URL: stripeEventQueue.queueUrl,
      },
      logRetention: RetentionDays.FIVE_DAYS,
      timeout: Duration.seconds(20),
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
        ],
      })
    );

    stripeEventQueue.grantSendMessages(lambda);

    const debugOrigins =
      props.stage === "beta"
        ? ["http://localhost:8080", "http://localhost:8081"]
        : [];

    const lambdaIntegration = new HttpLambdaIntegration(
      "PaymentsLambdaApiIntegration",
      lambda
    );

    const domainName = new DomainName(this, "ApiDomainName", {
      domainName: `payments.${props.domainName}`,
      certificate: props.certificate,
    });

    const api = new HttpApi(this, "PaymentsApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-id",
        ],
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST],
        allowOrigins: [`https://app.${props.domainName}`, ...debugOrigins],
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
      recordName: `payments.${props.domainName}`,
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
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Remove this line in prod
    });

    stripeTempPaymentTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    const subscriptionTableName = "SubscriptionTable";

    this.subscriptionsTable = new Table(this, "SubscriptionTable", {
      tableName: subscriptionTableName,
      partitionKey: {
        name: "id",
        type: AttributeType.STRING,
      },
      sortKey: {
        name: "composite_key",
        type: AttributeType.STRING,
      },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Remove this line in prod,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    const subscriptionLambda = new DockerImageFunction(
      this,
      "SubscriptionServiceLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["app.subscription_handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          POST_QUEUE_URL: stripeEventQueue.queueUrl,
          SUBSCRIPTION_TABLE_NAME: subscriptionTableName, // TODO: Add to scheduler
        },
        timeout: Duration.seconds(20),
      }
    );

    this.subscriptionsTable.grant(
      subscriptionLambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    const sqsEventSource = new SqsEventSource(stripeEventQueue, {
      reportBatchItemFailures: true,
    });
    subscriptionLambda.addEventSource(sqsEventSource);

    stripeEventQueue.grantConsumeMessages(subscriptionLambda);
  }
}
