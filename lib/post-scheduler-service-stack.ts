import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpMethod,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Table } from "aws-cdk-lib/aws-dynamodb";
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
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { AuthorizerServiceStack } from "./authorizer-service-stack";

interface PostSchedulerServiceStackProps extends StackProps {
  webDomainName: string;
  baseApiEndpoint: string;
  userPoolArn: string;
  certificate: Certificate;
  stage: string;
  authorizerServiceStack: AuthorizerServiceStack;
  alarmTopic: ITopic;
  hostedZone: IHostedZone;
  subscriptionsTable: Table;
  usageTable: Table;
  redditSecretName: string;
  cursorEncSecretName: string;
  userPoolId: string;
  pendingAuthorizationsTable: Table;
  postTable: Table;
  redditAccountsTable: Table;
  importRedditPostTable: Table;
  eventQueue: Queue;
  teamTable: Table;
  eventTable: Table;
}

export class PostSchedulerServiceStack extends Stack {
  api: HttpApi;
  constructor(
    scope: Construct,
    id: string,
    props: PostSchedulerServiceStackProps
  ) {
    super(scope, id, props);

    const telegramSecretName = "TelegramFeedbackKey";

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
          cmd: ["app.api_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_TABLE_NAME: props.postTable.tableName,
        DOMAIN_NAME: props.webDomainName,
        BASE_API_ENDPOINT: props.baseApiEndpoint,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
        USAGE_TABLE_NAME: props.usageTable.tableName,
        REDDIT_SECRET_NAME: props.redditSecretName,
        REDDIT_ACCOUNTS_TABLE_NAME: props.redditAccountsTable.tableName,
        CURSOR_ENC_KEY_NAME: props.cursorEncSecretName,
        USER_POOL_ID: props.userPoolId,
        PENDING_AUTHORIZATIONS_TABLE_NAME:
          props.pendingAuthorizationsTable.tableName,
        IMPORT_REDDIT_POST_TABLE_NAME: props.importRedditPostTable.tableName,
        EVENT_QUEUE_URL: props.eventQueue.queueUrl,
        TEAM_TABLE_NAME: props.teamTable.tableName,
        EVENT_TABLE_NAME: props.eventTable.tableName,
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
              "cognito-idp:AdminGetUser",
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
      domainName: `api.${props.webDomainName}`,
      certificate: props.certificate,
    });

    const debugOrigins =
      props.stage !== "prod"
        ? ["http://postwiz.internal:8080", "http://app.postwiz.internal:8081"]
        : [];

    this.api = new HttpApi(this, "RedditPostSchedulerHttpApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-id",
          "x-as",
          "x-context",
          "x-spoof",
        ],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.PUT,
        ],
        allowOrigins: [`https://app.${props.webDomainName}`, ...debugOrigins],
        allowCredentials: true,
      },
      defaultIntegration: lambdaIntegration,
      defaultAuthorizer: props.authorizerServiceStack.makeAuthorizer("main"),
      defaultDomainMapping:
        props.stage === "localstack"
          ? undefined
          : {
              domainName,
              mappingKey: "v1",
            },
    });

    if (props.stage === "localstack") {
      Tags.of(this.api).add("_custom_id_", "postwiz");
    }

    this.api.addRoutes({
      path: "/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.OPTIONS],
      authorizer: new HttpNoneAuthorizer(),
    });

    this.api.addRoutes({
      path: "/reddit/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.POST, HttpMethod.DELETE],
    });

    this.api.addRoutes({
      path: "/user",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.PUT, HttpMethod.DELETE],
    });

    this.api.addRoutes({
      path: "/reddit/interactive/accept-connection",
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

    if (props.stage !== "localstack") {
      // Must also add an A alias record pointing to API endpoint
      new ARecord(this, "ApiARecord", {
        target: RecordTarget.fromAlias(apiDomainRecordTarget),
        recordName: `api.${props.webDomainName}`,
        zone: props.hostedZone,
      });
    }

    // "grant" is preferred over "grantReadWrite" to exclude the "Scan" permission.
    props.postTable.grant(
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

    props.eventTable.grant(lambda, "dynamodb:PutItem");

    props.eventQueue.grantSendMessages(lambda);

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicMainApiLambdas",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm

    new Alarm(this, "MainApiErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Feedback Bot failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "MainApiThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Feedback Bot is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    const feedbackLambda = new DockerImageFunction(this, "FeedbackLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.feedback_api_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        TELEGRAM_SECRET_NAME: telegramSecretName,
        USER_POOL_ID: props.userPoolId,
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

    this.api.addRoutes({
      path: "/support/{proxy+}",
      integration: feedbackLambdaIntegration,
      methods: [HttpMethod.POST],
    });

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

    props.pendingAuthorizationsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    props.redditAccountsTable.grant(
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

    props.importRedditPostTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:Query",
      "dynamodb:BatchGetItem"
    );

    props.teamTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:Query",
      "dynamodb:BatchWriteItem"
    );
  }
}
