import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  Alarm,
  Metric,
  TreatMissingData,
  Unit,
} from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { ILogGroup, LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface Props extends StackProps {
  stage: string;
  socialAccountsTable: Table;
  redditApplicationSecret: ISecret;
  redgifsSecret: ISecret;
  imgvaultSecret: ISecret;
  baseApiEndpoint: string;
  postTable: Table;
  alarmTopic: ITopic;
  contentFilesystemTable: Table;
  imgurClientId: string;
  fireDateIndexName: string;
  subscriptionsTable: Table;
  thirdPartyUploadTrackerTable: Table;
}

export class RedditPostSubmissionServiceStack extends Stack {
  queue: Queue;
  logGroup: ILogGroup;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const scheduledPostDlq = new Queue(this, "RedditScheduledPostDLQ");
    this.queue = new Queue(this, "RedditScheduledPostQueue", {
      deadLetterQueue: {
        queue: scheduledPostDlq,
        maxReceiveCount: 3,
      },
      visibilityTimeout: Duration.minutes(5),
    });

    const profilingGroup = new ProfilingGroup(
      this,
      "RedditPostSubmissionProfilingGroup",
      {
        profilingGroupName: "PostSubmitter",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      },
    );

    const lambda = new DockerImageFunction(this, "RedditPostSubmissionLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["post_submitter.runner.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
        REDDIT_SECRET_NAME: props.redditApplicationSecret.secretName,
        REDGIFS_SECRET_NAME: props.redgifsSecret.secretName,
        IMGVAULT_SECRET_NAME: props.imgvaultSecret.secretName,
        BASE_API_ENDPOINT: props.baseApiEndpoint,
        POST_TABLE_NAME: props.postTable.tableName,
        CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        IMGUR_CLIENT_ID: props.imgurClientId,
        DATE_INDEX_NAME: props.fireDateIndexName,
        SUBSCRIPTIONS_TABLE_NAME: props.subscriptionsTable.tableName,
        THIRD_PARTY_UPLOAD_TRACKER_TABLE_NAME:
          props.thirdPartyUploadTrackerTable.tableName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "RedditPostSubmitter",
      },
      // This timeout tries to account for the worst case scenario (ie: 3 200MB videos to
      // download/upload in one go). When I have usage data to go off of, I can create
      // smarter alarms and timeouts.
      timeout: Duration.minutes(3),
      tracing: Tracing.ACTIVE,
    });
    this.logGroup = new LogGroup(this, "RedditPostSubmissionLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    profilingGroup.grantPublish(lambda);

    // Granting individually so that "scan" isn't granted.
    props.socialAccountsTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:ConditionCheckItem",
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem", // For updating authorizations
      "dynamodb:UpdateItem", // For updating authorizations
    );

    props.postTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:UpdateItem",
      "dynamodb:PutItem",
    );

    props.contentFilesystemTable.grant(lambda, "dynamodb:GetItem");
    props.subscriptionsTable.grant(lambda, "dynamodb:GetItem");
    props.thirdPartyUploadTrackerTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:UpdateItem",
      "dynamodb:PutItem",
    );

    const sqsEventSource = new SqsEventSource(this.queue, {
      reportBatchItemFailures: true,
      batchSize: 3,
    });
    lambda.addEventSource(sqsEventSource);

    this.queue.grantConsumeMessages(lambda);

    props.redditApplicationSecret.grantRead(lambda);
    props.redgifsSecret.grantRead(lambda);
    props.imgvaultSecret.grantRead(lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    new Alarm(this, "RedditPostSubmissionLatencyAlarm", {
      metric: lambda.metricDuration({
        statistic: "max",
        unit: Unit.SECONDS,
      }),
      threshold: 3 * 60,
      evaluationPeriods: 1,
      alarmDescription:
        "Experienced a single submission runtime of over 3 minutes.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPostSubmissionErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Post Submitter failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPostSubmissionThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Post Submitter is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPostFailureDLQAlarm", {
      metric: scheduledPostDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Post failed. Stuck in DLQ.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPrawLoadSubmissionAlarm", {
      alarmName: "RedditPrawLoadSubmissionAlarm",
      alarmDescription:
        "Fires when praw's Reddit.submission() [loading a post's info from Reddit for auto-delete and analytics] fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: {
          ExternalDependency: "Reddit",
          MethodName: "Reddit.submission",
          Operation: "LoadSubmission",
        },
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPrawDeleteSubmissionAlarm", {
      alarmName: "RedditPrawDeleteSubmissionAlarm",
      alarmDescription:
        "Fires when praw's Submission.delete() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: {
          ExternalDependency: "Reddit",
          MethodName: "Submission.delete",
          Operation: "DeleteSubmission",
        },
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);
  }
}
