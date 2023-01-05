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

interface PostLoaderServiceStackProps extends StackProps {
  stage: string;
  postTable: Table;
  fireDateIndexName: string;
  postQueue: Queue;
  alarmTopic: ITopic;
  subscriptionTable: Table;
  usageTable: Table;
}

export class PostLoaderServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: PostLoaderServiceStackProps
  ) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "PostLoaderLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["post_submitter.loader.handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_TABLE_NAME: props.postTable.tableName,
        DATE_INDEX_NAME: props.fireDateIndexName,
        POST_QUEUE_URL: props.postQueue.queueUrl,
        USAGE_TABLE_NAME: props.usageTable.tableName,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionTable.tableName,
      },
      timeout: Duration.seconds(20),
    });

    props.postTable.grant(lambda, "dynamodb:Query", "dynamodb:UpdateItem");
    props.subscriptionTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");
    props.usageTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");

    props.postQueue.grantSendMessages(lambda);

    new Rule(this, "PostEnqueueRule", {
      schedule: Schedule.cron({
        minute: "*/5",
      }),
      targets: [new LambdaFunction(lambda)],
    });

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicFeedbackLambda",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm

    new Alarm(this, "PostLoaderErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Post Enqueuer failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "PostLoaderThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Post Enqueuer is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
