import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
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
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";

interface TableWatcherServiceStackProps extends StackProps {
  stage: StageName;
  postTable: Table;
  contentFilesystemTable: Table;
  eventsQueue: Queue;
  eventTable: Table;
  alarmTopic: ITopic;
}

export class TableWatcherServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: TableWatcherServiceStackProps,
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
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          POST_TABLE_NAME: props.postTable.tableName,
          EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
          EVENT_TABLE_NAME: props.eventTable.tableName,
          CONTENT_FILESYSTEM_TABLE_NAME: props.contentFilesystemTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "TableWatcher",
        },
        timeout: Duration.seconds(20),
        logFormat: "JSON",
      },
    );
    new LogGroup(this, "TableWatcherLambdaLogGroup", {
      logGroupName: `/aws/lambda/${tableWatcherLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.postTable.grantStreamRead(tableWatcherLambda);
    props.eventsQueue.grantSendMessages(tableWatcherLambda);

    const deadLetterQueue = new Queue(this, "TableWatcherServiceDLQ");

    tableWatcherLambda.addEventSource(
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
      }),
    );

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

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

    if (props.stage === "prod") {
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
}
