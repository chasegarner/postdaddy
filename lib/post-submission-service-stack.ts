import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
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
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface PostSubmissionServiceStackProps extends StackProps {
  stage: string;
  redditAccountsTable: Table;
  redditSecretName: string;
  baseApiEndpoint: string;
  postTable: Table;
  alarmTopic: ITopic;
  contentFilesystemTable: Table;
}

export class PostSubmissionServiceStack extends Stack {
  queue: Queue;
  constructor(
    scope: Construct,
    id: string,
    props: PostSubmissionServiceStackProps
  ) {
    super(scope, id, props);

    const imgurClientId = "4682dce69de7062";

    const scheduledPostDql = new Queue(this, "ScheduledPostDQL");
    this.queue = new Queue(this, "ScheduledPostQueue", {
      deadLetterQueue: {
        queue: scheduledPostDql,
        maxReceiveCount: 1,
      },
    });

    const profilingGroup = new ProfilingGroup(
      this,
      "PostSubmissionProfilingGroup",
      {
        profilingGroupName: "PostSubmitter",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      }
    );

    const lambda = new DockerImageFunction(this, "PostSubmissionLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["post_submitter.runner.handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_QUEUE_URL: this.queue.queueUrl,
        REDDIT_ACCOUNTS_TABLE_NAME: props.redditAccountsTable.tableName,
        REDDIT_SECRET_NAME: props.redditSecretName,
        BASE_API_ENDPOINT: props.baseApiEndpoint,
        POST_TABLE_NAME: props.postTable.tableName,
        CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        IMGUR_CLIENT_ID: imgurClientId,
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });

    profilingGroup.grantPublish(lambda);

    // Granting individually so that "scan" isn't granted.
    props.redditAccountsTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:ConditionCheckItem",
      "dynamodb:GetItem",
      "dynamodb:Query"
    );

    props.postTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:UpdateItem",
      "dynamodb:PutItem"
    );

    props.contentFilesystemTable.grant(lambda, "dynamodb:GetItem");

    const sqsEventSource = new SqsEventSource(this.queue, {
      reportBatchItemFailures: true,
    });
    lambda.addEventSource(sqsEventSource);

    this.queue.grantConsumeMessages(lambda);

    const applicationSecret = Secret.fromSecretNameV2(
      this,
      "RedditAppSecretRef",
      props.redditSecretName
    );
    applicationSecret.grantRead(lambda);

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicSubmissionLambda",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm

    new Alarm(this, "SubmissionErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Post Submitter failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "SubmissionThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Post Submitter is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "PostFailureDLQAlarm", {
      metric: scheduledPostDql.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Post failed. Stuck in DLQ.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
