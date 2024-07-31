import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  Alarm,
  DimensionsMap,
  MathExpression,
  Metric,
  TreatMissingData,
  Unit,
} from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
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
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";

interface Props extends StackProps {
  stage: StageName;
  socialAccountsTable: Table;
  redditApplicationSecret: ISecret;
  redgifsSecret: ISecret;
  imgvaultSecret: ISecret;
  baseApiEndpoint: string;
  postTable: Table;
  alarmTopic: ITopic;
  alertTopic: ITopic;
  contentFilesystemTable: Table;
  imgurClientId: string;
  fireDateIndexName: string;
  subscriptionsTable: Table;
  thirdPartyUploadTrackerTable: Table;
  appConfigBucket: IBucket;
  sendEmailQueue: IQueue;
  usersTable: ITable;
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
        APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
        SEND_EMAIL_QUEUE_URL: props.sendEmailQueue.queueName,
        USERS_TABLE_NAME: props.usersTable.tableName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "RedditPostSubmissionService",
      },
      logFormat: "JSON",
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

    props.usersTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");

    props.appConfigBucket.grantRead(lambda);

    const sqsEventSource = new SqsEventSource(this.queue, {
      reportBatchItemFailures: true,
      batchSize: 3,
    });
    lambda.addEventSource(sqsEventSource);

    this.queue.grantConsumeMessages(lambda);
    props.sendEmailQueue.grantSendMessages(lambda);

    props.redditApplicationSecret.grantRead(lambda);
    props.redgifsSecret.grantRead(lambda);
    props.imgvaultSecret.grantRead(lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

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

    if (props.stage === "prod") {
      const alertAction = new SnsAction(props.alertTopic);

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

      new Alarm(this, "RedditPostSubmissionThrottleAlarm", {
        metric: lambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription:
          "The Lamba-based Post Submitter is getting throttled.",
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

      // AuthorizeSession - When PRAW pulls scopes to pre-authorize the client

      const authorizeSessionDimensions = makeMetricDimensions(
        "AuthorizeSession",
        "asyncpraw.Reddit.auth.scopes",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, authorizeSessionDimensions, alarmAction);
      makeTransientFailureAlarm(this, authorizeSessionDimensions, alarmAction);

      new Alarm(this, "RedditAuthorizeSessionRevokedTokenFailureAlarm", {
        alarmName: "RedditAuthorizeSessionRevokedTokenFailureAlarm",
        alarmDescription:
          "Fires when praw's Reddit.auth.scopes() fails from revoked tokens too often.",
        metric: new Metric({
          namespace: "PostDaddy",
          metricName: "RevokedTokenFailure",
          dimensionsMap: authorizeSessionDimensions,
          statistic: "Sum",
        }),
        threshold: 3,
        evaluationPeriods: 3,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);

      // LoadSubredditInfo - When a subreddit's data is loaded in preparation for submission

      const loadSubredditInfoDimensions = makeMetricDimensions(
        "LoadSubredditInfo",
        "asyncpraw.Subreddit.load",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, loadSubredditInfoDimensions, alarmAction);
      makeTransientFailureAlarm(this, loadSubredditInfoDimensions, alarmAction);

      new Alarm(this, "RedditLoadSubredditInfoUserNotAuthorizedAlarm", {
        alarmName: "RedditLoadSubredditInfoUserNotAuthorizedAlarm",
        alarmDescription:
          "Fires when praw's Subreddit.load() fails because the user is not authorized.",
        metric: new Metric({
          namespace: "PostDaddy",
          metricName: "UserNotAuthorizedForSubreddit",
          dimensionsMap: loadSubredditInfoDimensions,
          statistic: "Sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);

      new Alarm(this, "RedditLoadSubredditInfoSubredditNotFoundAlarm", {
        alarmName: "RedditLoadSubredditInfoSubredditNotFoundAlarm",
        alarmDescription:
          "Fires when praw's Subreddit.load() fails because the subreddit can't be found.",
        metric: new Metric({
          namespace: "PostDaddy",
          metricName: "SubredditNotFound",
          dimensionsMap: loadSubredditInfoDimensions,
          statistic: "Sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alertAction);

      // GetPostFlair - When a subreddit flair is loaded to attempt to match a flair ID

      const getPostFlairDimensions = makeMetricDimensions(
        "GetPostFlair",
        "asyncpraw.SubredditLinkFlairTemplates.user_selectable",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, getPostFlairDimensions, alarmAction);
      makeTransientFailureAlarm(this, getPostFlairDimensions, alarmAction);

      // SubmitImage - An image is submitted to Reddit

      const submitImageDimensions = makeMetricDimensions(
        "SubmitImage",
        "asyncpraw.Subreddit.submit_image",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, submitImageDimensions, alarmAction);
      makeTransientFailureAlarm(this, submitImageDimensions, alarmAction);

      new Alarm(this, "RedditSubmitImagePostErrorAlarm", {
        alarmName: "RedditSubmitImagePostErrorAlarm",
        alarmDescription:
          "Fires when praw's Subreddit.submit_image() fails due to one or more validation errors returned from Reddit.",
        metric: new Metric({
          namespace: "PostDaddy",
          metricName: "PostError",
          dimensionsMap: submitImageDimensions,
          statistic: "Sum",
        }),
        threshold: 3,
        evaluationPeriods: 3,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);

      // SubmitVideo - A video is submitted to Reddit

      const submitVideoDimensions = makeMetricDimensions(
        "SubmitVideo",
        "asyncpraw.Subreddit.submit_video",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, submitVideoDimensions, alarmAction);
      makeTransientFailureAlarm(this, submitVideoDimensions, alarmAction);

      new Alarm(this, "RedditSubmitVideoPostErrorAlarm", {
        alarmName: "RedditSubmitVideoPostErrorAlarm",
        alarmDescription:
          "Fires when praw's Subreddit.submit_video() fails due to one or more validation errors returned from Reddit.",
        metric: new Metric({
          namespace: "PostDaddy",
          metricName: "PostError",
          dimensionsMap: submitVideoDimensions,
          statistic: "Sum",
        }),
        threshold: 3,
        evaluationPeriods: 3,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);

      // SubmitTextOrLink - Text content or a link is submitted to Reddit

      const submitTextOrLinkDimensions = makeMetricDimensions(
        "SubmitTextOrLink",
        "asyncpraw.Subreddit.submit",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, submitTextOrLinkDimensions, alarmAction);
      makeTransientFailureAlarm(this, submitTextOrLinkDimensions, alarmAction);

      new Alarm(this, "RedditSubmitTextOrLinkPostErrorAlarm", {
        alarmName: "RedditSubmitTextOrLinkPostErrorAlarm",
        alarmDescription:
          "Fires when praw's Subreddit.submit() fails due to one or more validation errors returned from Reddit.",
        metric: new Metric({
          namespace: "PostDaddy",
          metricName: "PostError",
          dimensionsMap: submitTextOrLinkDimensions,
          statistic: "Sum",
        }),
        threshold: 3,
        evaluationPeriods: 3,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);

      // SetOriginalContent - Original content is set on a post immeidately after posting, if applicable

      const setOriginalContentDimensions = makeMetricDimensions(
        "SetOriginalContent",
        "asyncpraw.SubmissionModeration.set_original_content",
        this.logGroup,
      );

      makeImmediateFailureAlarm(
        this,
        setOriginalContentDimensions,
        alarmAction,
      );
      makeTransientFailureAlarm(
        this,
        setOriginalContentDimensions,
        alarmAction,
      );

      new Alarm(this, "RedditSetOriginalContentDisallowedAlarm", {
        alarmName: "RedditSetOriginalContentDisallowedAlarm",
        alarmDescription:
          "Fires when praw's SubmissionModeration.set_original_content() fails because it's not allowed in the subreddit.",
        metric: new Metric({
          namespace: "PostDaddy",
          metricName: "Disallowed",
          dimensionsMap: setOriginalContentDimensions,
          statistic: "Sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);

      // LoadSubmission - Performed when loading submission info for inital stats,
      // deletions, and analytic stats updates

      const loadSubmissionDimensions = makeMetricDimensions(
        "LoadSubmission",
        "asyncpraw.Reddit.submission",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, loadSubmissionDimensions, alarmAction);
      makeTransientFailureAlarm(this, loadSubmissionDimensions, alarmAction);

      // LoadRedditor - Performed just after initializing a client, a quick
      // check to see if the Reddit account is suspended

      const loadRedditorDimensions = makeMetricDimensions(
        "LoadRedditor",
        "asyncpraw.Reddit.redditor",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, loadRedditorDimensions, alarmAction);
      makeSuspensionAnomalyAlarm(this, loadRedditorDimensions, 6, alarmAction);
      makeTransientFailureAlarm(this, loadRedditorDimensions, alarmAction);

      // PostComment - When comments are posted after submitting a post

      const postCommentDimensions = makeMetricDimensions(
        "PostComment",
        "asyncpraw.Submission.reply",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, postCommentDimensions, alarmAction);
      makeTransientFailureAlarm(this, postCommentDimensions, alarmAction);

      // DeleteSubmission - When a submission is deleted via auto-delete

      const deleteSubmissionDimensions = makeMetricDimensions(
        "DeleteSubmission",
        "asyncpraw.Submission.delete",
        this.logGroup,
      );

      makeImmediateFailureAlarm(this, deleteSubmissionDimensions, alarmAction);
      makeTransientFailureAlarm(this, deleteSubmissionDimensions, alarmAction);
    }
  }
}

function makeMetricDimensions(
  operation: string,
  methodName: string,
  logGroup: ILogGroup,
) {
  return {
    ExternalDependency: "Reddit",
    MethodName: methodName,
    Operation: operation,
    ServiceName: "RedditPostSubmissionService",
    ServiceType: "AWS::Lambda::Function",
    LogGroup: logGroup.logGroupPhysicalName().replace(/^\/aws\/lambda\//, ""),
  };
}

function makeImmediateFailureAlarm(
  construct: Construct,
  dimensions: DimensionsMap,
  alarmAction: SnsAction,
) {
  const alarmName = `Reddit${dimensions["Operation"]}FailureAlarm`;
  return new Alarm(construct, alarmName, {
    alarmName,
    alarmDescription: `Fires when ${dimensions["MethodName"]}() fails non-transiently.`,
    metric: new Metric({
      namespace: "PostDaddy",
      metricName: "Failure",
      dimensionsMap: dimensions,
      statistic: "Sum",
      period: Duration.minutes(1),
    }),
    threshold: 1,
    evaluationPeriods: 1,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(alarmAction);
}

function makeSuspensionAnomalyAlarm(
  construct: Construct,
  dimensions: DimensionsMap,
  minPostsThreshold: number,
  alarmAction: SnsAction,
) {
  const alarmName = `RedditSuspensionDetectionAnomalyAlarm`;

  const suspensionsMetric = new Metric({
    namespace: "PostDaddy",
    metricName: "Suspended",
    dimensionsMap: dimensions,
    statistic: "Sum",
    period: Duration.minutes(10),
  });

  const nonSuspensionsMetric = new Metric({
    namespace: "PostDaddy",
    metricName: "Success",
    dimensionsMap: dimensions,
    statistic: "Sum",
    period: Duration.minutes(10),
  });

  const totalVolumeMetric = new MathExpression({
    expression: "recordedSuspensions + recordedNonSuspensions",
    usingMetrics: {
      recordedSuspensions: suspensionsMetric,
      recordedNonSuspensions: nonSuspensionsMetric,
    },
  });

  const failureRatioMetric = new MathExpression({
    expression: `IF(totalVolume >= ${minPostsThreshold}, IF(recordedNonSuspensions > 0, recordedSuspensions / recordedNonSuspensions, 0), 0)`,
    usingMetrics: {
      recordedSuspensions: suspensionsMetric,
      recordedNonSuspensions: nonSuspensionsMetric,
      totalVolume: totalVolumeMetric,
    },
  });

  return new Alarm(construct, alarmName, {
    alarmName,
    alarmDescription: `Fires when Reddit account suspension detection may be experiencing an anomaly.`,
    metric: failureRatioMetric,
    threshold: 0.3,
    evaluationPeriods: 2,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(alarmAction);
}

function makeTransientFailureAlarm(
  construct: Construct,
  dimensions: DimensionsMap,
  alarmAction: SnsAction,
) {
  const alarmName = `Reddit${dimensions["Operation"]}TransientFailureAlarm`;
  return new Alarm(construct, alarmName, {
    alarmName,
    alarmDescription: `Fires when ${dimensions["MethodName"]}() fails transiently too often.`,
    metric: new Metric({
      namespace: "PostDaddy",
      metricName: "TransientFailure",
      dimensionsMap: dimensions,
      statistic: "Sum",
    }),
    threshold: 3,
    evaluationPeriods: 3,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(alarmAction);
}
