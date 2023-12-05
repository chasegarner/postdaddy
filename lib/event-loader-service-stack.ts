import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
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
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";

interface EventLoaderServiceStackProps extends StackProps {
  stage: StageName;
  eventTable: Table;
  eventTableFireIndexName: string;
  eventsQueue: Queue;
  alarmTopic: ITopic;
}

export class EventLoaderServiceStack extends Stack {
  queue: Queue;
  constructor(
    scope: Construct,
    id: string,
    props: EventLoaderServiceStackProps,
  ) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "EventLoaderService", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["events.loader.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        EVENT_QUEUE_URL: props.eventsQueue.queueUrl,
        FIRE_DATE_INDEX_NAME: props.eventTableFireIndexName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "EventLoader",
      },
      timeout: Duration.minutes(5),
      logFormat: "JSON",
    });
    new LogGroup(this, "EventLoaderServiceLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.eventTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");
    props.eventsQueue.grantSendMessages(lambda);

    new Rule(this, "EventLoaderCronRule", {
      schedule: Schedule.cron({
        minute: "*/1",
      }),
      targets: [new LambdaFunction(lambda)],
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a long runtime alarm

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

    if (props.stage === "prod") {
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
}
