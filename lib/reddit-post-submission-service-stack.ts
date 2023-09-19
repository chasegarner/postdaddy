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

    // AuthorizeSession - When PRAW pulls scopes to pre-authorize the client

    const authorizeSessionDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "Reddit.auth.scopes",
      Operation: "AuthorizeSession",
    };

    new Alarm(this, "RedditAuthorizeSessionFalureAlarm", {
      alarmName: "RedditAuthorizeSessionFalureAlarm",
      alarmDescription:
        "Fires when praw's Reddit.auth.scopes() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: authorizeSessionDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditAuthorizeSessionTransientFailureAlarm", {
      alarmName: "RedditAuthorizeSessionTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Reddit.auth.scopes() fails transiently too often.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: authorizeSessionDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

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
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // LoadSubredditInfo - When a subreddit's data is loaded in preparation for submission

    const loadSubredditInfoDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "Subreddit.load",
      Operation: "LoadSubredditInfo",
    };

    new Alarm(this, "RedditLoadSubredditInfoFailureAlarm", {
      alarmName: "RedditLoadSubredditInfoFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.load() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: loadSubredditInfoDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditLoadSubredditInfoTransientFailureAlarm", {
      alarmName: "RedditLoadSubredditInfoTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.load() fails transiently too often.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: loadSubredditInfoDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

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
      treatMissingData: TreatMissingData.IGNORE,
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
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // GetPostFlair - When a subreddit flair is loaded to attempt to match a flair ID

    const getPostFlairDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "SubredditLinkFlairTemplates.user_selectable",
      Operation: "GetPostFlair",
    };

    new Alarm(this, "RedditGetPostFlairFailureAlarm", {
      alarmName: "RedditGetPostFlairFailureAlarm",
      alarmDescription:
        "Fires when praw's SubredditLinkFlairTemplates.user_selectable() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: getPostFlairDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditLoadSubredditInfoTransientFailureAlarm", {
      alarmName: "RedditLoadSubredditInfoTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's SubredditLinkFlairTemplates.user_selectable() fails transiently too often.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: getPostFlairDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // SubmitImage - An image is submitted to Reddit

    const submitImageDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "Subreddit.submit_image",
      Operation: "SubmitImage",
    };

    new Alarm(this, "RedditSubmitImageFailureAlarm", {
      alarmName: "RedditSubmitImageFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.submit_image() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: submitImageDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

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
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditSubmitImageTransientFailureAlarm", {
      alarmName: "RedditSubmitImageTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.submit_image() fails transiently too often.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: submitImageDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // SubmitVideo - A video is submitted to Reddit

    const submitVideoDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "Subreddit.submit_video",
      Operation: "SubmitVideo",
    };

    new Alarm(this, "RedditSubmitVideoFailureAlarm", {
      alarmName: "RedditSubmitVideoFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.submit_video() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: submitVideoDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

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
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditSubmitVideoTransientFailureAlarm", {
      alarmName: "RedditSubmitVideoTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.submit_video() fails transiently too often.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: submitVideoDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // SubmitTextOrLink - Text content or a link is submitted to Reddit

    const submitTextOrLinkDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "Subreddit.submit",
      Operation: "SubmitTextOrLink",
    };

    new Alarm(this, "RedditSubmitTextOrLinkFailureAlarm", {
      alarmName: "RedditSubmitTextOrLinkFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.submit() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: submitTextOrLinkDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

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
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditSubmitTextOrLinkTransientFailureAlarm", {
      alarmName: "RedditSubmitTextOrLinkTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Subreddit.submit() fails transiently too often.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: submitTextOrLinkDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // SetOriginalContent - Original content is set on a post immeidately after posting, if applicable

    const setOriginalContentDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "SubmissionModeration.set_original_content",
      Operation: "SetOriginalContent",
    };

    new Alarm(this, "RedditSetOriginalContentFailureAlarm", {
      alarmName: "RedditSetOriginalContentFailureAlarm",
      alarmDescription:
        "Fires when praw's SubmissionModeration.set_original_content() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: setOriginalContentDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditSetOriginalContentTransientFailureAlarm", {
      alarmName: "RedditSetOriginalContentTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's SubmissionModeration.set_original_content() fails transiently too often.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: setOriginalContentDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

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
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // LoadSubmission - Performed when loading submission info for inital stats,
    // deletions, and analytic stats updates

    const loadSubmissionDimension = {
      ExternalDependency: "Reddit",
      MethodName: "Reddit.submission",
      Operation: "LoadSubmission",
    };

    new Alarm(this, "RedditPrawLoadSubmissionFailureAlarm", {
      alarmName: "RedditPrawLoadSubmissionFailureAlarm",
      alarmDescription:
        "Fires when praw's Reddit.submission() [loading a post's info from Reddit for auto-delete and analytics] fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: loadSubmissionDimension,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPrawLoadSubmissionTransientFailureAlarm", {
      alarmName: "RedditPrawLoadSubmissionTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Reddit.submission() [loading a post's info from Reddit for auto-delete and analytics] fails transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: loadSubmissionDimension,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // PostComment - When comments are posted after submitting a post

    const postCommentDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "Submission.reply",
      Operation: "PostComment",
    };

    new Alarm(this, "RedditPostCommentFailureAlarm", {
      alarmName: "RedditPostCommentFailureAlarm",
      alarmDescription:
        "Fires when praw's Submission.reply() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: postCommentDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPostCommentTransientFailureAlarm", {
      alarmName: "RedditPostCommentTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Submission.reply() fails transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: postCommentDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    // DeleteSubmission - When a submission is deleted via auto-delete

    const deleteSubmissionDimensions = {
      ExternalDependency: "Reddit",
      MethodName: "Submission.delete",
      Operation: "DeleteSubmission",
    };

    new Alarm(this, "RedditPrawDeleteSubmissionFailureAlarm", {
      alarmName: "RedditPrawDeleteSubmissionFailureAlarm",
      alarmDescription:
        "Fires when praw's Submission.delete() fails non-transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: deleteSubmissionDimensions,
        statistic: "Sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditPrawDeleteSubmissionTransientFailureAlarm", {
      alarmName: "RedditPrawDeleteSubmissionTransientFailureAlarm",
      alarmDescription:
        "Fires when praw's Submission.delete() fails transiently.",
      metric: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: deleteSubmissionDimensions,
        statistic: "Sum",
      }),
      threshold: 3,
      evaluationPeriods: 3,
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);
  }
}
