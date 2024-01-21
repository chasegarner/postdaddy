import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
import { Rule, Schedule } from "aws-cdk-lib/aws-events";
import { LambdaFunction } from "aws-cdk-lib/aws-events-targets";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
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
import { IBucket } from "aws-cdk-lib/aws-s3";

interface PostLoaderServiceStackProps extends StackProps {
  stage: StageName;
  postTable: Table;
  fireDateIndexName: string;
  redditPostQueue: Queue;
  alarmTopic: ITopic;
  subscriptionTable: Table;
  usageTrackingTable: Table;
  usersTable: Table;
  appConfigBucket: IBucket;
  socialAccountsTable: ITable;
}

export class PostLoaderServiceStack extends Stack {
  logGroup: LogGroup;
  constructor(
    scope: Construct,
    id: string,
    props: PostLoaderServiceStackProps,
  ) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "PostLoaderLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["post_submitter.loader.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_TABLE_NAME: props.postTable.tableName,
        DATE_INDEX_NAME: props.fireDateIndexName,
        REDDIT_POST_QUEUE_URL: props.redditPostQueue.queueUrl,
        USAGE_TABLE_NAME: props.usageTrackingTable.tableName,
        SUBSCRIPTION_TABLE_NAME: props.subscriptionTable.tableName,
        USERS_TABLE_NAME: props.usersTable.tableName,
        APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "PostLoader",
        SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
      },
      timeout: Duration.seconds(20),
      logFormat: "JSON",
    });
    this.logGroup = new LogGroup(this, "PostLoaderLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.appConfigBucket.grantRead(lambda);

    props.postTable.grant(lambda, "dynamodb:Query", "dynamodb:UpdateItem");
    props.subscriptionTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");
    props.usageTrackingTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
    );
    props.usersTable.grant(lambda, "dynamodb:GetItem", "dynamodb:Query");
    props.socialAccountsTable.grant(lambda, "dynamodb:Query");

    props.redditPostQueue.grantSendMessages(lambda);

    new Rule(this, "PostEnqueueCronRule", {
      schedule: Schedule.cron({
        minute: "*/5",
      }),
      targets: [new LambdaFunction(lambda)],
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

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

    if (props.stage === "prod") {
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
}
