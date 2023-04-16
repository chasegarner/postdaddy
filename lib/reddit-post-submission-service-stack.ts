import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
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
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface Props extends StackProps {
  stage: string;
  redditAccountsTable: Table;
  redditApplicationSecret: ISecret;
  baseApiEndpoint: string;
  postTable: Table;
  alarmTopic: ITopic;
  contentFilesystemTable: Table;
  imgurClientId: string;
  fireDateIndexName: string;
}

export class RedditPostSubmissionServiceStack extends Stack {
  queue: Queue;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const scheduledPostDlq = new Queue(this, "RedditScheduledPostDLQ");
    this.queue = new Queue(this, "RedditScheduledPostQueue", {
      deadLetterQueue: {
        queue: scheduledPostDlq,
        maxReceiveCount: 1,
      },
    });

    const profilingGroup = new ProfilingGroup(
      this,
      "RedditPostSubmissionProfilingGroup",
      {
        profilingGroupName: "PostSubmitter",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      }
    );

    const lambda = new DockerImageFunction(this, "RedditPostSubmissionLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["post_submitter.runner.handler"],
        }
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        REDDIT_ACCOUNTS_TABLE_NAME: props.redditAccountsTable.tableName,
        REDDIT_SECRET_NAME: props.redditApplicationSecret.secretName,
        BASE_API_ENDPOINT: props.baseApiEndpoint,
        POST_TABLE_NAME: props.postTable.tableName,
        CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        IMGUR_CLIENT_ID: props.imgurClientId,
        DATE_INDEX_NAME: props.fireDateIndexName,
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });
    new LogGroup(this, "RedditPostSubmissionLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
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

    props.redditApplicationSecret.grantRead(lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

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
  }
}
