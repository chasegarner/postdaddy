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

interface TableWatcherServiceStackProps extends StackProps {
  stage: string;
  redditPostsTable: Table;
  contentFilesystemTable: Table;
  eventQueue: Queue;
  eventTable: Table;
  alarmTopic: ITopic;
}

export class TableWatcherServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: TableWatcherServiceStackProps
  ) {
    super(scope, id, props);

    const tableWatcherLambda = new DockerImageFunction(
      this,
      "TableWatcherLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["watcher.app.handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          POST_TABLE_NAME: props.redditPostsTable.tableName,
          EVENT_QUEUE_URL: props.eventQueue.queueUrl,
          EVENT_TABLE_NAME: props.eventTable.tableName,
          CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
        },
        timeout: Duration.seconds(20),
      }
    );

    props.redditPostsTable.grantStreamRead(tableWatcherLambda);
    props.eventQueue.grantSendMessages(tableWatcherLambda);

    const deadLetterQueue = new Queue(this, "TableWatcherServiceDLQ");

    tableWatcherLambda.addEventSource(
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

    tableWatcherLambda.addEventSource(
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
              OldImage: {
                filename: {
                  S: FilterRule.exists(),
                },
              },
            },
          }),
          FilterCriteria.filter({
            eventName: FilterRule.isEqual("MODIFY"),
            dynamodb: {
              OldImage: {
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

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicTableWatcherLambda",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm

    new Alarm(this, "TableWatcherErrorAlarm", {
      metric: tableWatcherLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based table watcher failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "TableWatcherThrottleAlarm", {
      metric: tableWatcherLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based table watcher is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
