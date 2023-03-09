import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import { Rule, Schedule } from "aws-cdk-lib/aws-events";
import { LambdaFunction } from "aws-cdk-lib/aws-events-targets";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface EventLoaderServiceStackProps extends StackProps {
  stage: string;
  eventTable: Table;
  eventTableFireIndexName: string;
  eventQueue: Queue;
  alarmTopic: ITopic;
}

export class EventLoaderServiceStack extends Stack {
  queue: Queue;
  constructor(
    scope: Construct,
    id: string,
    props: EventLoaderServiceStackProps
  ) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "EventLoaderService", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["events.loader.handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        EVENT_QUEUE_URL: props.eventQueue.queueUrl,
        FIRE_DATE_INDEX_NAME: props.eventTableFireIndexName,
      },
      timeout: Duration.minutes(5),
    });

    props.eventTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");
    props.eventQueue.grantSendMessages(lambda);

    new Rule(this, "EventLoaderCronRule", {
      schedule: Schedule.cron({
        minute: "*/1",
      }),
      targets: [new LambdaFunction(lambda)],
    });

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicEventLoaderLambda",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a long runtime alarm

    new Alarm(this, "EventLoaderErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Event Loader service failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "PostLoaderThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Event Loader service is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
