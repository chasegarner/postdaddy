import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { ITable } from "aws-cdk-lib/aws-dynamodb";
import { Rule, Schedule } from "aws-cdk-lib/aws-events";
import { LambdaFunction } from "aws-cdk-lib/aws-events-targets";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { IQueue, Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface Props extends StackProps {
  stage: string;
  alarmTopic: ITopic;
  socialAccountsTable: ITable;
  emailQueue: IQueue;
}

export class AccountConnectionExpirationReminderService extends Stack {
  queue: Queue;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const emailEnqueuerLambda = new DockerImageFunction(
      this,
      "AccountConnectionExpirationReminderEnqueuerService",
      {
        memorySize: 512,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["account_alerts.loader.handler"],
          }
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
          EMAIL_QUEUE_URL: props.emailQueue.queueUrl,
        },
        timeout: Duration.minutes(5),
      }
    );
    new LogGroup(
      this,
      "AccountConnectionExpirationReminderEnqueuerServiceLogGroup",
      {
        logGroupName: `/aws/lambda/${emailEnqueuerLambda.functionName}`,
        retention: RetentionDays.THREE_MONTHS,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      }
    );

    props.socialAccountsTable.grant(emailEnqueuerLambda, "dynamodb:Query");
    props.emailQueue.grantSendMessages(emailEnqueuerLambda);

    new Rule(this, "AccountConnectionExpirationReminderCronRule", {
      schedule: Schedule.cron({
        minute: "5",
        hour: "0",
      }),
      targets: [new LambdaFunction(emailEnqueuerLambda)],
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a long runtime alarm

    new Alarm(this, "AccountConnectionExpirationReminderEnqueuerErrorAlarm", {
      metric: emailEnqueuerLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Account Connection Expiration Reminder Enqueuer service failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "PostLoaderThrottleAlarm", {
      metric: emailEnqueuerLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Account Connection Expiration Reminder Enqueuer service is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
