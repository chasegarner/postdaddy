import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  ComputePlatform,
  ProfilingGroup,
} from "aws-cdk-lib/aws-codeguruprofiler";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { IHostedZone } from "aws-cdk-lib/aws-route53";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import path = require("path");
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import { StageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";

interface Props extends StackProps {
  stage: StageName;
  domainName: string;
  hostedZone: IHostedZone;
  authorizerServiceStack: AuthorizerServiceStack;
  userPoolId: string;
  userPoolArn: string;
  redditIndexTable: Table;
  redditIndexingQueue: Queue;
  redditIndexingDlq: Queue;
  settingsTable: Table;
  alarmTopic: ITopic;
  redditSecret: ISecret;
  socialAccountsTable: ITable;
  usersTable: ITable;
  appConfigBucket: IBucket;
}

export class RedditIndexingServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const indexProfilingGroup = new ProfilingGroup(
      this,
      "IndexingLambdaProfilingGroup",
      {
        profilingGroupName: "IndexingLambda",
        computePlatform: ComputePlatform.AWS_LAMBDA,
      },
    );

    const indexingLambda = new DockerImageFunction(this, "IndexingLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["indexing.listener.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        INDEX_TABLE_NAME: props.redditIndexTable.tableName,
        REDDIT_SECRET_NAME: props.redditSecret.secretName,
        SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "IndexingService",
      },
      timeout: Duration.seconds(90),
      // This is just a good guess, feel free to adjust or remove the limit if/when throttles get hit
      reservedConcurrentExecutions: 100,
      logFormat: "JSON",
    });
    new LogGroup(this, "IndexingLambdaLogGroup", {
      logGroupName: `/aws/lambda/${indexingLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    indexProfilingGroup.grantPublish(indexingLambda);

    indexingLambda.role?.attachInlinePolicy(
      new Policy(this, "IndexingLambdaInlinePolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "dynamodb:Query",
              "dynamodb:GetItem",
              "dynamodb:UpdateItem",
            ],
            resources: [props.socialAccountsTable.tableArn],
            effect: Effect.ALLOW,
            conditions: {
              "ForAllValues:StringEquals": {
                "dynamodb:LeadingKeys": ["PostDaddy"],
              },
            },
          }),
        ],
      }),
    );

    const sqsEventSource = new SqsEventSource(props.redditIndexingQueue, {
      reportBatchItemFailures: true,
      batchSize: 1,
    });
    indexingLambda.addEventSource(sqsEventSource);
    props.redditIndexingQueue.grantConsumeMessages(indexingLambda);
    props.redditSecret.grantRead(indexingLambda);

    props.redditIndexTable.grant(
      indexingLambda,
      "dynamodb:BatchGetItem",
      "dynamodb:Query",
      "dynamodb:GetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    );

    const alarmAction = new SnsAction(props.alarmTopic);

    new Alarm(this, "IndexingServiceErrorAlarm", {
      metric: indexingLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Reddit indexing service is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "IndexingServiceThrottleAlarm", {
        metric: indexingLambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription:
          "The Lamba-based Post Submitter is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    new Alarm(this, "IndexingServiceDlqAlarm", {
      metric: props.redditIndexingDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Indexing Service has jobs in the DLQ.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
