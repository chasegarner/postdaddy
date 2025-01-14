import {
  HttpApi,
  HttpMethod,
  HttpNoneAuthorizer,
} from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { Duration, RemovalPolicy, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { ILogGroup, LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { StageName, getEffectiveStageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";
import { addLemonsqueezyAlarms } from "./alarms/lemonsqueezy";

interface Props extends StackProps {
  api: HttpApi;
  webDomainName: string;
  baseApiEndpoint: string;
  userPoolArn: string;
  stage: StageName;
  alarmTopic: ITopic;
  subscriptionsTable: Table;
  usageTrackingTable: Table;
  redditApplicationSecret: ISecret;
  userPoolId: string;
  pendingAuthorizationsTable: Table;
  postTable: Table;
  socialAccountsTable: Table;
  settingsTable: Table;
  redditPostImportTable: Table;
  eventsQueue: Queue;
  teamTable: Table;
  eventTable: Table;
  redditIndexingQueue: Queue;
  redditIndexTable: Table;
  subredditManagementTable: Table;
  contentFilesystemTable: Table;
  usersTable: Table;
  ucSecret: ISecret;
  cursorEncSecret: ISecret;
  lemonsqueezySecret: ISecret;
  imgurClientId: string;
  filterTrackerTable: Table;
  crispSecret: ISecret;
  authorizerServiceStack: AuthorizerServiceStack;
  fireDateIndexName: string;
  redgifsSecret: ISecret;
  tiktokSecret: ISecret;
  thirdPartyUploadTrackerTable: ITable;
  imgvaultSecret: ISecret;
  operationLockTable: ITable;
  cleanupQueue: IQueue;
  customerAnalyticsTable: ITable;
  maxmindSecret: ISecret;
  churnTable: ITable;
  sendEmailQueue: IQueue;
  appConfigBucket: IBucket;
  emailMarketingEnabled: boolean;
}

export class ApiServiceStack extends Stack {
  logGroup: ILogGroup;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const serviceName = "MainApi";

    const profilingGroup = new ProfilingGroup(this, "MainApiProfilingGroup", {
      profilingGroupName: "MainApi",
      computePlatform: ComputePlatform.AWS_LAMBDA,
    });

    const lambda = new DockerImageFunction(this, "ApiServiceLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["api.app.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_TABLE_NAME: props.postTable.tableName,
        DOMAIN_NAME: props.webDomainName,
        BASE_API_ENDPOINT: props.baseApiEndpoint,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
        USAGE_TABLE_NAME: props.usageTrackingTable.tableName,
        REDDIT_SECRET_NAME: props.redditApplicationSecret.secretName,
        SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
        SETTINGS_TABLE_NAME: props.settingsTable.tableName,
        CURSOR_ENC_KEY_NAME: props.cursorEncSecret.secretName,
        USER_POOL_ID: props.userPoolId,
        PENDING_AUTHORIZATIONS_TABLE_NAME:
          props.pendingAuthorizationsTable.tableName,
        IMPORT_REDDIT_POST_TABLE_NAME: props.redditPostImportTable.tableName,
        EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
        TEAM_TABLE_NAME: props.teamTable.tableName,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        INDEXING_QUEUE_URL: props.redditIndexingQueue.queueUrl,
        INDEX_TABLE_NAME: props.redditIndexTable.tableName,
        SUBREDDIT_MANAGEMENT_TABLE_NAME:
          props.subredditManagementTable.tableName,
        UC_SECRET_NAME: props.ucSecret.secretName,
        CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        IMGUR_CLIENT_ID: props.imgurClientId,
        USERS_TABLE_NAME: props.usersTable.tableName,
        FILTER_TRACKER_TABLE_NAME: props.filterTrackerTable.tableName,
        CRISP_SECRET_NAME: props.crispSecret.secretName,
        IMGVAULT_SECRET_NAME: props.imgvaultSecret.secretName,
        REDGIFS_SECRET_NAME: props.redgifsSecret.secretName,
        TIKTOK_SECRET_NAME: props.tiktokSecret.secretName,
        LEMONSQUEEZY_SECRET_NAME: props.lemonsqueezySecret.secretName,
        DATE_INDEX_NAME: props.fireDateIndexName,
        THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME:
          props.thirdPartyUploadTrackerTable.tableName,
        OPERATION_LOCK_TABLE_NAME: props.operationLockTable.tableName,
        CLEANUP_QUEUE_URL: props.cleanupQueue.queueUrl,
        CUSTOMER_ANALYTICS_TABLE_NAME: props.customerAnalyticsTable.tableName,
        MAXMIND_SECRET_NAME: props.maxmindSecret.secretName,
        CHURN_TABLE_NAME: props.churnTable.tableName,
        SEND_EMAIL_QUEUE_URL: props.sendEmailQueue.queueName,
        APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
        EFFECTIVE_STAGE: getEffectiveStageName(props.stage),
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: serviceName,
        EMAIL_MARKETING_ENABLED: props.emailMarketingEnabled ? "true" : "false",
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
      logFormat: "JSON",
    });
    this.logGroup = new LogGroup(this, "ApiServiceLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const latest = lambda.addAlias("Live");

    if (props.stage === "prod") {
      // const autoScaling = latest.addAutoScaling({
      //   maxCapacity: 15,
      // });
      // autoScaling.scaleOnUtilization({
      //   utilizationTarget: 0.7,
      // });
    }

    profilingGroup.grantPublish(lambda);
    props.cursorEncSecret.grantRead(lambda);

    props.maxmindSecret.grantRead(lambda);

    lambda.role?.attachInlinePolicy(
      new Policy(this, "ApiServiceInlinePolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:GetUser",
              "cognito-idp:ListUsers",
              "cognito-idp:UpdateUserAttributes",
              "cognito-idp:AdminUpdateUserAttributes",
              "cognito-idp:AdminGetUser",
              "cognito-idp:AdminDisableUser",
              "cognito-idp:AdminEnableUser",
            ],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    const lambdaIntegration = new HttpLambdaIntegration(
      "ApiServiceHttpIntegration",
      props.stage === "prod" ? latest : lambda,
    );

    props.api.addRoutes({
      path: "/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.OPTIONS],
      authorizer: props.authorizerServiceStack.makeOriginAuthorizer(
        "MainApiOptionsAuthorizer",
      ),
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

    if (props.stage != "prod") {
      props.api.addRoutes({
        path: "/scalar",
        integration: lambdaIntegration,
        methods: [HttpMethod.GET],
        authorizer: new HttpNoneAuthorizer(),
      });
      props.api.addRoutes({
        path: "/scalar/openapi.json",
        integration: lambdaIntegration,
        methods: [HttpMethod.GET],
        authorizer: new HttpNoneAuthorizer(),
      });
    }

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

    const redditResponseAuthorizer =
      props.authorizerServiceStack.makeOriginAuthorizer(
        "MainApiRedditResponseAuthorizer",
      );

    props.api.addRoutes({
      path: "/admin/reddit/interactive/accept-connection",
      methods: [HttpMethod.GET],
      integration: lambdaIntegration,
      authorizer: redditResponseAuthorizer,
    });

    props.api.addRoutes({
      path: "/reddit/interactive/accept-connection",
      methods: [HttpMethod.GET],
      integration: lambdaIntegration,
      authorizer: redditResponseAuthorizer,
    });

    props.api.addRoutes({
      path: "/redgifs/interactive/accept-connection",
      methods: [HttpMethod.GET],
      integration: lambdaIntegration,
      authorizer: props.authorizerServiceStack.makeOriginAuthorizer(
        "MainApiRedgifsResponseAuthorizer",
      ),
    });

    props.api.addRoutes({
      path: "/tiktok/interactive/accept-connection",
      methods: [HttpMethod.GET],
      integration: lambdaIntegration,
      authorizer: props.authorizerServiceStack.makeOriginAuthorizer(
        "MainApiTikTokResponseAuthorizer",
      ),
    });

    props.api.addRoutes({
      path: "/public/subscription/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET],
      authorizer: new HttpNoneAuthorizer(),
    });

    props.api.addRoutes({
      path: "/reddit/data/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET],
    });

    props.api.addRoutes({
      path: "/public/reddit/data/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.GET, HttpMethod.PUT],
      authorizer: props.authorizerServiceStack.makeOriginAuthorizer(
        "IndexingApiPublicAuthorizer",
      ),
    });

    props.api.addRoutes({
      path: "/admin/reddit/data/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.PUT],
      authorizer: props.authorizerServiceStack.makeHmacAuthorizer(
        "IndexingApiAdminAuthorizer",
      ),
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
      "dynamodb:DeleteItem",
    );

    props.settingsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    );

    props.eventTable.grant(
      lambda,
      "dynamodb:DeleteItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
    );

    props.subredditManagementTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    );

    props.eventsQueue.grantSendMessages(lambda);
    props.cleanupQueue.grantSendMessages(lambda);
    props.sendEmailQueue.grantSendMessages(lambda);

    props.redditIndexingQueue.grantSendMessages(lambda);
    props.redditIndexTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:BatchGetItem",
      "dynamodb:Query",
    );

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
      "dynamodb:DeleteItem",
      "dynamodb:TransactWriteItems",
    );

    props.filterTrackerTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    );

    props.ucSecret.grantRead(lambda);
    props.crispSecret.grantRead(lambda);
    props.redgifsSecret.grantRead(lambda);
    props.tiktokSecret.grantRead(lambda);
    props.imgvaultSecret.grantRead(lambda);
    props.lemonsqueezySecret.grantRead(lambda);

    props.usersTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query",
    );

    props.operationLockTable.grant(lambda, "dynamodb:PutItem");

    props.customerAnalyticsTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:UpdateItem",
    );

    props.churnTable.grant(
      lambda,
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query",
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
      alarmDescription: "The main API service is returning errors.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "MainApiThrottleAlarm", {
        metric: lambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The main API service is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    props.redditApplicationSecret.grantRead(lambda);

    props.pendingAuthorizationsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    props.socialAccountsTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:GetRecords",
      "dynamodb:GetShardIterator",
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    props.subscriptionsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:BatchGetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    props.usageTrackingTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
    );

    props.redditPostImportTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:Query",
      "dynamodb:BatchGetItem",
    );

    props.teamTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:Query",
      "dynamodb:BatchWriteItem",
    );

    props.thirdPartyUploadTrackerTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:UpdateItem",
    );

    if (props.stage === "prod") {
      addLemonsqueezyAlarms(this, alarmAction, serviceName, this.logGroup);
    }
  }
}
