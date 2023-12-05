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
import { ITopic } from "aws-cdk-lib/aws-sns";
import { IQueue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
  alarmTopic: ITopic;
  socialAccountsTable: ITable;
  socialAccountsTableTokenRotationIndexName: string;
  eventsQueue: IQueue;
  eventsTable: ITable;
}

export class AccountConnectionTokenRotationServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const tokenRotationEnqueuerLambda = new DockerImageFunction(
      this,
      "AccountConnectionTokenRotationEnqueuerService",
      {
        memorySize: 512,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["account_token_rotation.app.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          SOCIAL_ACCOUNTS_TABLE_NAME: props.socialAccountsTable.tableName,
          SOCIAL_ACCOUNTS_TABLE_TOKEN_ROTATION_INDEX_NAME:
            props.socialAccountsTableTokenRotationIndexName,
          EVENTS_QUEUE_URL: props.eventsQueue.queueUrl,
          EVENTS_TABLE_NAME: props.eventsTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "AccountConnectionTokenRotationEnqueuerService",
        },
        timeout: Duration.minutes(5),
        logFormat: "JSON",
      },
    );
    new LogGroup(
      this,
      "AccountConnectionTokenRotationEnqueuerServiceLogGroup",
      {
        logGroupName: `/aws/lambda/${tokenRotationEnqueuerLambda.functionName}`,
        retention: RetentionDays.THREE_MONTHS,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      },
    );

    props.socialAccountsTable.grant(
      tokenRotationEnqueuerLambda,
      "dynamodb:Query",
    );
    props.eventsQueue.grantSendMessages(tokenRotationEnqueuerLambda);

    new Rule(this, "AccountConnectionTokenRotationEnqueuerServiceCronRule", {
      schedule: Schedule.cron({
        minute: "5",
        hour: "0",
      }),
      targets: [new LambdaFunction(tokenRotationEnqueuerLambda)],
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a long runtime alarm

    new Alarm(this, "AccountConnectionTokenRotationEnqueuerServiceErrorAlarm", {
      metric: tokenRotationEnqueuerLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The AccountConnectionTokenRotationEnqueuerService failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(
        this,
        "AccountConnectionTokenRotationEnqueuerServiceThrottleAlarm",
        {
          metric: tokenRotationEnqueuerLambda.metricThrottles({
            period: Duration.minutes(5),
            statistic: "sum",
          }),
          threshold: 1,
          evaluationPeriods: 1,
          alarmDescription:
            "The AccountConnectionTokenRotationEnqueuerService is getting throttled.",
          treatMissingData: TreatMissingData.NOT_BREACHING,
        },
      ).addAlarmAction(alarmAction);
    }
  }
}
