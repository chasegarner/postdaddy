import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpMethod,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  AttributeType,
  BillingMode,
  StreamViewType,
  Table,
} from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import {
  ARecord,
  IAliasRecordTarget,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { Topic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";
import { AuthorizerServiceStack } from "./authorizer-service-stack";

interface PostSchedulerServiceStackProps extends StackProps {
  domainName: string;
  userPoolArn: string;
  certificate: Certificate;
  stage: string;
  authorizerServiceStack: AuthorizerServiceStack;
  alarmTopicArn: string;
  hostedZone: IHostedZone;
  subscriptionsTable: Table;
  usageTable: Table;
  redditSecretName: string;
  cursorEncSecretName: string;
  userPoolId: string;
}

export class PostSchedulerServiceStack extends Stack {
  table: Table;
  dateIndexName: string;
  redditAccountsTable: Table;

  constructor(
    scope: Construct,
    id: string,
    props: PostSchedulerServiceStackProps
  ) {
    super(scope, id, props);

    const appId = "schedule-for-reddit";
    const telegramSecretName = "TelegramFeedbackKey";

    // TODO: Before going into production, some backup and replication options should be specified.
    this.table = new Table(this, "RedditPostTable", {
      partitionKey: { name: "app_team_id", type: AttributeType.STRING },
      sortKey: { name: "sort_key", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Remove this line in prod
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
    });

    this.dateIndexName = "FireDateLookupIndex";

    this.table.addGlobalSecondaryIndex({
      indexName: this.dateIndexName,
      partitionKey: { name: "fire_date", type: AttributeType.STRING },
      sortKey: { name: "composite_key", type: AttributeType.STRING },
    });

    this.table.addLocalSecondaryIndex({
      indexName: "GroupLookupIndex",
      sortKey: { name: "composite_key", type: AttributeType.STRING },
    });

    this.table.addLocalSecondaryIndex({
      indexName: "CalendarLookupIndex",
      sortKey: { name: "calendar_key", type: AttributeType.STRING },
    });

    this.redditAccountsTable = new Table(
      this,
      "RegisteredRedditAccountsTable",
      {
        tableName: "RegisteredRedditAccounts",
        partitionKey: {
          name: "app_team_id",
          type: AttributeType.STRING,
        },
        sortKey: {
          name: "sort_key",
          type: AttributeType.STRING,
        },
        billingMode: BillingMode.PAY_PER_REQUEST,
        removalPolicy: RemovalPolicy.DESTROY, // TODO: Remove this line in prod,
        stream: StreamViewType.NEW_AND_OLD_IMAGES,
      }
    );

    const cursorEncSecret = Secret.fromSecretNameV2(
      this,
      "CursorSecretReference",
      props.cursorEncSecretName
    );

    const lambda = new DockerImageFunction(this, "RedditPostSchedulerLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.scheduler_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_TABLE_NAME: this.table.tableName,
        APP_ID: appId,
        DOMAIN_NAME: props.domainName,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
        USAGE_TABLE_NAME: props.usageTable.tableName,
        REDDIT_SECRET_NAME: props.redditSecretName,
        REDDIT_ACCOUNTS_TABLE_NAME: this.redditAccountsTable.tableName,
        CURSOR_ENC_KEY_NAME: props.cursorEncSecretName,
        USER_POOL_ID: props.userPoolId,
      },
      logRetention: RetentionDays.FIVE_DAYS,
      timeout: Duration.seconds(20),
    });

    cursorEncSecret.grantRead(lambda);

    // TODO: Update for production, setting a retention period
    // lambda.logGroup.applyRemovalPolicy(RemovalPolicy.DESTROY);

    lambda.role?.attachInlinePolicy(
      new Policy(this, "ReadUserPoolPolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:GetUser",
              "cognito-idp:ListUsers",
              "cognito-idp:UpdateUserAttributes",
              "cognito-idp:AdminUpdateUserAttributes",
            ],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: ["ses:SendEmail"],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    const lambdaIntegration = new HttpLambdaIntegration(
      "RPSLambdaApiIntegration",
      lambda
    );

    const domainName = new DomainName(this, "ApiDomainName", {
      domainName: `api.${props.domainName}`,
      certificate: props.certificate,
    });

    const debugOrigins =
      props.stage === "dev"
        ? ["http://localhost:8080", "http://localhost:8081"]
        : [];

    const api = new HttpApi(this, "RedditPostSchedulerHttpApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-id",
          "x-as",
          "x-context",
        ],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.PUT,
        ],
        allowOrigins: [`https://app.${props.domainName}`, ...debugOrigins],
        allowCredentials: true,
      },
      defaultIntegration: lambdaIntegration,
      defaultAuthorizer: props.authorizerServiceStack.authorizer,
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

    api.addRoutes({
      path: "/reddit/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.POST, HttpMethod.DELETE],
    });

    api.addRoutes({
      path: "/user",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.PUT, HttpMethod.DELETE],
    });

    api.addRoutes({
      path: "/reddit/interactive/accept-connection",
      methods: [HttpMethod.GET],
      integration: lambdaIntegration,
      authorizer: new HttpNoneAuthorizer(),
    });

    api.addRoutes({
      path: "/user/interactive/confirm-email-update",
      methods: [HttpMethod.GET],
      integration: lambdaIntegration,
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
    new ARecord(this, "ApiARecord", {
      target: RecordTarget.fromAlias(apiDomainRecordTarget),
      recordName: `api.${props.domainName}`,
      zone: props.hostedZone,
    });

    // "grant" is preferred over "grantReadWrite" to exclude the "Scan" permission.
    this.table.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:GetRecords",
      "dynamodb:GetShardIterator",
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    const feedbackLambda = new DockerImageFunction(this, "FeedbackLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.feedback_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        APP_ID: appId,
        STAGE: props.stage,
        TELEGRAM_SECRET_NAME: telegramSecretName,
      },
      logRetention: RetentionDays.FIVE_DAYS,
      timeout: Duration.seconds(20),
    });

    // TODO: Update for production, setting a retention period
    // lambda.logGroup.applyRemovalPolicy(RemovalPolicy.DESTROY);

    const secret = Secret.fromSecretNameV2(
      this,
      "TelegramSecretReference",
      telegramSecretName
    );

    feedbackLambda.role?.attachInlinePolicy(
      new Policy(this, "ReadUserPoolPolicyForFeedback", {
        statements: [
          new PolicyStatement({
            actions: ["cognito-idp:GetUser"],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    secret.grantRead(feedbackLambda);

    const feedbackLambdaIntegration = new HttpLambdaIntegration(
      "RPSFeedbackLambdaApiIntegration",
      feedbackLambda
    );

    api.addRoutes({
      path: "/support/{proxy+}",
      integration: feedbackLambdaIntegration,
      methods: [HttpMethod.POST],
    });

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicFeedbackLambda",
      props.alarmTopicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm

    new Alarm(this, "FeedbackBotErrorAlarm", {
      metric: feedbackLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Feedback Bot failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "FeedbackBotThrottleAlarm", {
      metric: feedbackLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Feedback Bot is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    const applicationSecret = Secret.fromSecretNameV2(
      this,
      "RedditScheduleAppSecretRef",
      props.redditSecretName
    );
    applicationSecret.grantRead(lambda);

    const redditAuthStateTable = new Table(this, "RedditAuthStateTable", {
      tableName: "RedditAuthStateTable",
      partitionKey: {
        name: "auth_id",
        type: AttributeType.STRING,
      },
      timeToLiveAttribute: "ttl",
      // billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Remove this line in prod
    });

    redditAuthStateTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    this.redditAccountsTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:GetRecords",
      "dynamodb:GetShardIterator",
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    if (props.stage !== "prod") {
      props.subscriptionsTable.grant(
        lambda,
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem"
      );
    } else {
      props.subscriptionsTable.grant(lambda, "dynamodb:GetItem");
    }

    props.usageTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");
  }
}
