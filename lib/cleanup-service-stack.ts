import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { ITable } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { IQueue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";

interface Props extends StackProps {
  cleanupQueue: IQueue;
  cleanupDlq: IQueue;
  stage: StageName;
  postTable: ITable;
  postTableIndexName: string;
  operationLockTable: ITable;
  alarmTopic: ITopic;
}

export class CleanupServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const profilingGroup = new ProfilingGroup(
      this,
      "CleanupServiceProfilingGroup",
      {
        profilingGroupName: "CleanupService",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      },
    );

    const lambda = new DockerImageFunction(this, "CleanupService", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["cleanup.app.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_TABLE_NAME: props.postTable.tableName,
        POST_TABLE_INDEX_NAME: props.postTableIndexName,
        OPERATION_LOCK_TABLE_NAME: props.operationLockTable.tableName,
        CLEANUP_QUEUE_URL: props.cleanupQueue.queueUrl,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "CleanupService",
      },
      timeout: Duration.minutes(10),
      tracing: Tracing.ACTIVE,
      logFormat: "JSON",
    });
    new LogGroup(this, "CleanupServiceLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    profilingGroup.grantPublish(lambda);

    props.alarmTopic.grantPublish(lambda);

    props.postTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:BatchWriteItem",
      "dynamodb:DeleteItem",
      "dynamodb:GetItem",
    );

    props.operationLockTable.grant(lambda, "dynamodb:DeleteItem");

    const sqsEventSource = new SqsEventSource(props.cleanupQueue, {
      reportBatchItemFailures: true,
      batchSize: 3,
    });
    lambda.addEventSource(sqsEventSource);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

    new Alarm(this, "CleanupServiceErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The CleanupService failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "CleanupServiceThrottleAlarm", {
        metric: lambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The CleanupService is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    new Alarm(this, "CleanupServiceFailureDlqAlarm", {
      metric: props.cleanupDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Cleanup event failed. Posted in DLQ for examination.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
