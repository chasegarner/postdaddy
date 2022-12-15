import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Table } from "aws-cdk-lib/aws-dynamodb";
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
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface UsageTrackerServiceStackProps extends StackProps {
  stage: string;
  usageTable: Table;
  subscriptionsTable: Table;
  redditAccountsTable: Table;
  redditPostsTable: Table;
  contentFilesystemTable: Table;
  alarmTopic: ITopic;
}

export class UsageTrackerServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: UsageTrackerServiceStackProps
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
            cmd: ["app.usage_tracker_handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          USAGE_TABLE_NAME: props.usageTable.tableName,
          POST_TABLE_NAME: props.redditPostsTable.tableName,
          ACCOUNTS_TABLE_NAME: props.redditAccountsTable.tableName,
          SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
          CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        },
        timeout: Duration.seconds(20),
      }
    );

    props.subscriptionsTable.grantStreamRead(usageTrackerLambda);
    props.redditAccountsTable.grantStreamRead(usageTrackerLambda);
    props.redditPostsTable.grantStreamRead(usageTrackerLambda);
    props.contentFilesystemTable.grantStreamRead(usageTrackerLambda);

    const deadLetterQueue = new Queue(this, "UsageStreamsDLQ");

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.subscriptionsTable, {
        startingPosition: StartingPosition.LATEST,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
      })
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.redditAccountsTable, {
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
                sort_key: {
                  S: FilterRule.beginsWith("account_"),
                },
              },
            },
          }),
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("REMOVE"),
            dynamodb: {
              OldImage: {
                sort_key: {
                  S: FilterRule.beginsWith("account_"),
                },
              },
            },
          }),
        ],
      })
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.redditPostsTable, {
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
      })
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
      })
    );

    props.usageTable.grant(
      usageTrackerLambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query"
    );

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicSubmissionLambda",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm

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
