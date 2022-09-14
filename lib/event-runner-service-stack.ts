import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface EventRunnerServiceStackProps extends StackProps {
  stage: string;
  redditAccountsTable: Table;
  redditSecretName: string;
  autoResponderTable: Table;
  postTable: Table;
  standardTopic: Topic;
  alarmTopic: ITopic;
  webDomainName: string;
  baseApiEndpoint: string;
  userPoolArn: string;
  userPoolId: string;
  teamTable: Table;
  eventTable: Table;
}

export class EventRunnerServiceStack extends Stack {
  queue: Queue;
  constructor(
    scope: Construct,
    id: string,
    props: EventRunnerServiceStackProps
  ) {
    super(scope, id, props);

    // TODO: Process 50 events at a time
    const eventsDlq = new Queue(this, "EventsDLQ");
    this.queue = new Queue(this, "EventsQueue", {
      visibilityTimeout: Duration.minutes(15),
      deadLetterQueue: {
        queue: eventsDlq,
        maxReceiveCount: 1,
      },
    });

    const lambda = new DockerImageFunction(this, "EventRunnerService", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.event_runner_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        REDDIT_SECRET_NAME: props.redditSecretName,
        AUTORESPONDER_TABLE_NAME: props.autoResponderTable.tableName,
        REDDIT_ACCOUNTS_TABLE_NAME: props.redditAccountsTable.tableName,
        POST_TABLE_NAME: props.postTable.tableName,
        DOMAIN_NAME: props.webDomainName,
        BASE_API_ENDPOINT: props.baseApiEndpoint,
        USER_POOL_ID: props.userPoolId,
        TEAM_TABLE_NAME: props.teamTable.tableName,
        EVENT_QUEUE_URL: this.queue.queueUrl,
        STANDARD_TOPIC_ARN: props.standardTopic.topicArn,
        ALARM_TOPIC_ARN: props.alarmTopic.topicArn,
      },
      timeout: Duration.minutes(15),
    });

    props.standardTopic.grantPublish(lambda);
    props.alarmTopic.grantPublish(lambda);

    // Granting individually so that "scan" isn't granted.
    props.redditAccountsTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:ConditionCheckItem",
      "dynamodb:GetItem",
      "dynamodb:Query"
    );

    props.postTable.grant(
      lambda,
      "dynamodb:Query",
      "dynamodb:BatchWriteItem",
      "dynamodb:DeleteItem",
      "dynamodb:GetItem"
    );

    props.autoResponderTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    // TODO: Probably too many permissions
    props.teamTable.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:UpdateItem"
    );

    props.eventTable.grant(lambda, "dynamodb:PutItem", "dynamodb:UpdateItem");

    lambda.role?.attachInlinePolicy(
      new Policy(this, "RunnerServicePolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:GetUser",
              "cognito-idp:AdminGetUser",
              "cognito-idp:ListUsers",
            ],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: ["ses:SendEmail"],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    const sqsEventSource = new SqsEventSource(this.queue, {
      reportBatchItemFailures: true,
    });
    lambda.addEventSource(sqsEventSource);

    this.queue.grantConsumeMessages(lambda);
    this.queue.grantSendMessages(lambda);

    const applicationSecret = Secret.fromSecretNameV2(
      this,
      "RedditAppSecretRef",
      props.redditSecretName
    );
    applicationSecret.grantRead(lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO: Add a high latency alarm

    new Alarm(this, "EventRunnerErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Event Runner service failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "EventRunnerThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Event Runner service is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "EventRunnerFailureDlqAlarm", {
      metric: eventsDlq.metricApproximateNumberOfMessagesVisible({
        statistic: "sum",
        period: Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Event failed. Posted in DLQ for examination.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
