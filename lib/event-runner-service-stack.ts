import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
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
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret, Secret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";
import { addLemonsqueezyAlarms } from "./alarms/lemonsqueezy";
import { addActiveCampaignAlarms } from "./alarms/activecampaign";

interface EventRunnerServiceStackProps extends StackProps {
  eventsQueue: Queue;
  eventsDlq: Queue;
  stage: StageName;
  socialAccountsTable: Table;
  postTable: Table;
  postTableIndexName: string;
  alarmTopic: ITopic;
  webDomainName: string;
  baseApiEndpoint: string;
  userPoolArn: string;
  userPoolId: string;
  usersTable: ITable;
  teamTable: Table;
  eventTable: Table;
  redditPostImportTable: Table;
  redditApplicationSecret: ISecret;
  redgifsSecret: ISecret;
  ucSecret: ISecret;
  contentFilesystemTable: Table;
  subredditManagerTable: Table;
  filterTrackerTable: Table;
  usageTable: ITable;
  lemonsqueezySecret: ISecret;
  subscriptionTable: ITable;
  activeCampaignSecret: ISecret;
  customerAnalyticsTable: ITable;
  maxmindSecret: ISecret;
  sendEmailQueue: IQueue;
  appConfigBucket: IBucket;
  emailMarketingEnabled: boolean;
}

export class EventRunnerServiceStack extends Stack {
  logGroup: LogGroup;
  constructor(
    scope: Construct,
    id: string,
    props: EventRunnerServiceStackProps,
  ) {
    super(scope, id, props);

    const serviceName = "EventRunner";

    const profilingGroup = new ProfilingGroup(
      this,
      "EventRunnerProfilingGroup",
      {
        profilingGroupName: "EventRunner",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      },
    );

    const lambda = new DockerImageFunction(this, "EventRunnerService", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["events.runner.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        REDDIT_SECRET_NAME: props.redditApplicationSecret.secretName,
        REDGIFS_SECRET_NAME: props.redgifsSecret.secretName,
        SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
        POST_TABLE_NAME: props.postTable.tableName,
        POST_TABLE_INDEX_NAME: props.postTableIndexName,
        DOMAIN_NAME: props.webDomainName,
        BASE_API_ENDPOINT: props.baseApiEndpoint,
        USER_POOL_ID: props.userPoolId,
        TEAM_TABLE_NAME: props.teamTable.tableName,
        EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
        ALARM_TOPIC_ARN: props.alarmTopic.topicArn,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        IMPORT_REDDIT_POST_TABLE_NAME: props.redditPostImportTable.tableName,
        UC_SECRET_NAME: props.ucSecret.secretName,
        CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        SUBREDDIT_MANAGER_TABLE_NAME: props.subredditManagerTable.tableName,
        FILTER_TRACKER_TABLE_NAME: props.filterTrackerTable.tableName,
        USAGE_TABLE_NAME: props.usageTable.tableName,
        USERS_TABLE_NAME: props.usersTable.tableName,
        LEMONSQUEEZY_SECRET_NAME: props.lemonsqueezySecret.secretName,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionTable.tableName,
        ACTIVE_CAMPAIGN_SECRET_NAME: props.activeCampaignSecret.secretName,
        EMAIL_MARKETING_ENABLED: props.emailMarketingEnabled ? "true" : "false",
        MAXMIND_SECRET_NAME: props.maxmindSecret.secretName,
        CUSTOMER_ANALYTICS_TABLE_NAME: props.customerAnalyticsTable.tableName,
        SEND_EMAIL_QUEUE_URL: props.sendEmailQueue.queueName,
        APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: serviceName,
      },
      timeout: Duration.seconds(30),
      tracing: Tracing.ACTIVE,
      logFormat: "JSON",
    });
    this.logGroup = new LogGroup(this, "EventRunnerServiceLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    profilingGroup.grantPublish(lambda);

    props.alarmTopic.grantPublish(lambda);

    // Granting individually so that "scan" isn't granted.
    props.socialAccountsTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:ConditionCheckItem",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
    );

    props.postTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:BatchWriteItem",
      "dynamodb:DeleteItem",
      "dynamodb:GetItem",
    );

    // TODO (PD-10): Probably too many permissions
    props.teamTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
    );

    props.eventTable.grant(lambda, "dynamodb:PutItem", "dynamodb:UpdateItem");

    props.redditPostImportTable.grant(
      lambda,
      "dynamodb:BatchWriteItem",
      "dynamodb:DeleteItem",
      "dynamodb:GetItem",
      "dynamodb:Query",
    );

    props.contentFilesystemTable.grant(
      lambda,
      "dynamodb:DeleteItem",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
    );

    props.usageTable.grant(
      lambda,
      "dynamodb:BatchWriteItem",
      "dynamodb:DeleteItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
    );

    props.subscriptionTable.grant(lambda, "dynamodb:GetItem");

    props.usersTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
    );

    props.subredditManagerTable.grant(lambda, "dynamodb:UpdateItem");
    props.filterTrackerTable.grant(lambda, "dynamodb:UpdateItem");

    props.customerAnalyticsTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:UpdateItem",
      "dynamodb:PutItem",
    );

    props.appConfigBucket.grantRead(lambda);

    lambda.role?.attachInlinePolicy(
      new Policy(this, "RunnerServicePolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:GetUser",
              "cognito-idp:AdminGetUser",
              "cognito-idp:AdminUpdateUserAttributes",
              "cognito-idp:ListUsers",
            ],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    const sqsEventSource = new SqsEventSource(props.eventsQueue, {
      reportBatchItemFailures: true,
      batchSize: 3,
    });
    lambda.addEventSource(sqsEventSource);

    props.eventsQueue.grantConsumeMessages(lambda);
    props.eventsQueue.grantSendMessages(lambda);
    props.sendEmailQueue.grantSendMessages(lambda);

    props.redditApplicationSecret.grantRead(lambda);
    props.redgifsSecret.grantRead(lambda);
    props.ucSecret.grantRead(lambda);
    props.lemonsqueezySecret.grantRead(lambda);
    props.activeCampaignSecret.grantRead(lambda);
    props.maxmindSecret.grantRead(lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

    new Alarm(this, "EventRunnerErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Event Runner service failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "EventRunnerThrottleAlarm", {
        metric: lambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The Event Runner service is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    new Alarm(this, "EventRunnerFailureDlqAlarm", {
      metric: props.eventsDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Event failed. Posted in DLQ for examination.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      addActiveCampaignAlarms(this, alarmAction, serviceName, this.logGroup);
      addLemonsqueezyAlarms(this, alarmAction, serviceName, this.logGroup);
    }
  }
}
