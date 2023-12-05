import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  FilterCriteria,
  FilterRule,
  StartingPosition,
} from "aws-cdk-lib/aws-lambda";
import {
  DynamoEventSource,
  SqsDlq,
} from "aws-cdk-lib/aws-lambda-event-sources";
import { ILogGroup, LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";

interface UsageTrackerServiceStackProps extends StackProps {
  stage: StageName;
  usageTrackingTable: Table;
  subscriptionsTable: Table;
  socialAccountsTable: Table;
  postTable: Table;
  contentFilesystemTable: Table;
  redditPostImportTable: Table;
  eventsQueue: IQueue;
  eventsTable: ITable;
  alarmTopic: ITopic;
}

export class UsageTrackerServiceStack extends Stack {
  logGroup: ILogGroup;
  constructor(
    scope: Construct,
    id: string,
    props: UsageTrackerServiceStackProps,
  ) {
    super(scope, id, props);

    const usageTrackerLambda = new DockerImageFunction(
      this,
      "UsageTrackerLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["usage_tracker.app.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          USAGE_TABLE_NAME: props.usageTrackingTable.tableName,
          POST_TABLE_NAME: props.postTable.tableName,
          SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
          SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
          CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
          REDDIT_POST_IMPORT_TABLE_NAME: props.redditPostImportTable.tableName,
          EVENTS_QUEUE_URL: props.eventsQueue.queueUrl,
          EVENTS_TABLE_NAME: props.eventsTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "UsageTracker",
        },
        timeout: Duration.seconds(20),
        logFormat: "JSON",
      },
    );
    this.logGroup = new LogGroup(this, "UsageTrackerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${usageTrackerLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.subscriptionsTable.grantStreamRead(usageTrackerLambda);
    props.socialAccountsTable.grantStreamRead(usageTrackerLambda);
    props.postTable.grantStreamRead(usageTrackerLambda);
    props.contentFilesystemTable.grantStreamRead(usageTrackerLambda);
    props.redditPostImportTable.grantStreamRead(usageTrackerLambda);

    const deadLetterQueue = new Queue(this, "UsageStreamsDLQ");

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.subscriptionsTable, {
        startingPosition: StartingPosition.LATEST,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
        filters: [
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("INSERT"),
            dynamodb: {
              NewImage: {
                sk: {
                  S: FilterRule.isEqual("subscription"),
                },
              },
            },
          }),
        ],
      }),
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.socialAccountsTable, {
        startingPosition: StartingPosition.LATEST,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
        filters: [
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("INSERT"),
            dynamodb: {
              NewImage: {
                sk: {
                  S: FilterRule.beginsWith("account_"),
                },
              },
            },
          }),
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("REMOVE"),
            dynamodb: {
              OldImage: {
                sk: {
                  S: FilterRule.beginsWith("account_"),
                },
              },
            },
          }),
        ],
      }),
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.postTable, {
        startingPosition: StartingPosition.LATEST,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
        filters: [
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("INSERT"),
            dynamodb: {
              NewImage: {
                type: {
                  S: FilterRule.isEqual("standalone"),
                },
              },
            },
          }),
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("MODIFY"),
            dynamodb: {
              OldImage: {
                type: {
                  S: FilterRule.isEqual("standalone"),
                },
              },
              NewImage: {
                type: {
                  S: FilterRule.isEqual("standalone"),
                },
              },
            },
          }),
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("REMOVE"),
            dynamodb: {
              OldImage: {
                type: {
                  S: FilterRule.isEqual("standalone"),
                },
              },
            },
          }),
        ],
      }),
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.contentFilesystemTable, {
        startingPosition: StartingPosition.LATEST,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
        filters: [
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("INSERT"),
            dynamodb: {
              NewImage: {
                filename: {
                  S: FilterRule.exists(),
                },
              },
            },
          }),
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("REMOVE"),
            dynamodb: {
              OldImage: {
                filename: {
                  S: FilterRule.exists(),
                },
              },
            },
          }),
        ],
      }),
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.redditPostImportTable, {
        startingPosition: StartingPosition.LATEST,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
        filters: [
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("INSERT"),
            dynamodb: {
              NewImage: {
                type: {
                  S: FilterRule.isEqual("session"),
                },
              },
            },
          }),
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("REMOVE"),
            dynamodb: {
              OldImage: {
                type: {
                  S: FilterRule.isEqual("session"),
                },
              },
            },
          }),
        ],
      }),
    );

    props.usageTrackingTable.grant(
      usageTrackerLambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query",
    );

    props.eventsQueue.grantSendMessages(usageTrackerLambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

    new Alarm(this, "UsageTrackerErrorAlarm", {
      metric: usageTrackerLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Lambda-based Usage Tracker Submitter failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "UsageTrackerThrottleAlarm", {
        metric: usageTrackerLambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The Lamba-based Usage Tracker is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }
  }
}
