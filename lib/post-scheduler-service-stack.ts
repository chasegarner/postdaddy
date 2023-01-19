import {
  HttpApi,
  HttpMethod,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret, Secret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface PostSchedulerServiceStackProps extends StackProps {
  api: HttpApi;
  webDomainName: string;
  baseApiEndpoint: string;
  userPoolArn: string;
  stage: string;
  alarmTopic: ITopic;
  subscriptionsTable: Table;
  usageTable: Table;
  redditSecretName: string;
  userPoolId: string;
  pendingAuthorizationsTable: Table;
  postTable: Table;
  redditAccountsTable: Table;
  settingsTable: Table;
  importRedditPostTable: Table;
  eventQueue: Queue;
  teamTable: Table;
  eventTable: Table;
  indexingQueue: Queue;
  indexTable: Table;
  subredditManagementTable: Table;
  contentFilesystemTable: Table;
  ucSecret: ISecret;
  cursorEncSecret: ISecret;
  imgurClientId: string;
}

export class PostSchedulerServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: PostSchedulerServiceStackProps
  ) {
    super(scope, id, props);

    const profilingGroup = new ProfilingGroup(this, "MainApiProfilingGroup", {
      profilingGroupName: "MainApi",
      computePlatform: ComputePlatform.AWS_LAMBDA,
    });

    const lambda = new DockerImageFunction(this, "RedditPostSchedulerLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["api.app.handler"],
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
        SETTINGS_TABLE_NAME: props.settingsTable.tableName,
        CURSOR_ENC_KEY_NAME: props.cursorEncSecret.secretName,
        USER_POOL_ID: props.userPoolId,
        PENDING_AUTHORIZATIONS_TABLE_NAME:
          props.pendingAuthorizationsTable.tableName,
        IMPORT_REDDIT_POST_TABLE_NAME: props.importRedditPostTable.tableName,
        EVENT_QUEUE_URL: props.eventQueue.queueUrl,
        TEAM_TABLE_NAME: props.teamTable.tableName,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        INDEXING_QUEUE_URL: props.indexingQueue.queueUrl,
        INDEX_TABLE_NAME: props.indexTable.tableName,
        SUBREDDIT_MANAGEMENT_TABLE_NAME:
          props.subredditManagementTable.tableName,
        UC_SECRET_NAME: props.ucSecret.secretName,
        CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        IMGUR_CLIENT_ID: props.imgurClientId,
      },
      logRetention: RetentionDays.FIVE_DAYS,
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });

    profilingGroup.grantPublish(lambda);
    props.cursorEncSecret.grantRead(lambda);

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

    props.api.addRoutes({
      path: "/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.OPTIONS],
      authorizer: new HttpNoneAuthorizer(),
    });

    props.api.addRoutes({
      path: "/{proxy+}",
      integration: lambdaIntegration,
      methods: [
        HttpMethod.GET,
        HttpMethod.PUT,
        HttpMethod.POST,
        HttpMethod.DELETE,
        HttpMethod.PATCH,
      ],
    });

    props.api.addRoutes({
      path: "/reddit/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.POST, HttpMethod.DELETE],
    });

    props.api.addRoutes({
      path: "/user",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.PUT, HttpMethod.DELETE],
    });

    props.api.addRoutes({
      path: "/reddit/interactive/accept-connection",
      methods: [HttpMethod.GET],
      integration: lambdaIntegration,
      authorizer: new HttpNoneAuthorizer(),
    });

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

    props.settingsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem"
    );

    props.eventTable.grant(lambda, "dynamodb:PutItem");

    props.subredditManagementTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem"
    );

    props.eventQueue.grantSendMessages(lambda);

    props.indexingQueue.grantSendMessages(lambda);
    props.indexTable.grant(lambda, "dynamodb:GetItem", "dynamodb:BatchGetItem");

    props.contentFilesystemTable.grant(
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

    props.ucSecret.grantRead(lambda);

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
