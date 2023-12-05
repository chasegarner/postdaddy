import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import {
  FilterPattern,
  ILogGroup,
  LogGroup,
  RetentionDays,
} from "aws-cdk-lib/aws-logs";
import { LambdaDestination } from "aws-cdk-lib/aws-logs-destinations";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import path = require("path");
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
  notificationTopic: ITopic;
  alertTopic: ITopic;
  alarmTopic: ITopic;
  manualAlertLogGroups: ILogGroup[];
  exceptionAlertLogGroups: ILogGroup[];
}

export class AlertListenerStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const logListenerLambda = new DockerImageFunction(
      this,
      "AlertListenerServiceLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["alert_listener.app.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          NOTIFICATION_TOPIC_ARN: props.notificationTopic.topicArn,
          ALERT_TOPIC_ARN: props.alertTopic.topicArn,
          ALARM_TOPIC_ARN: props.alarmTopic.topicArn,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "AlertListenerService",
        },
        timeout: Duration.seconds(5),
        tracing: Tracing.ACTIVE,
        logFormat: "JSON",
      },
    );
    new LogGroup(this, "AlertListenerServiceLambdaLogGroup", {
      logGroupName: `/aws/lambda/${logListenerLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.notificationTopic.grantPublish(logListenerLambda);
    props.alertTopic.grantPublish(logListenerLambda);
    props.alarmTopic.grantPublish(logListenerLambda);

    // This pattern is hardcoded in the alerts.py module
    const triggerPattern = "TRIGGER_29A7xJ_Uc_Np";

    props.manualAlertLogGroups.forEach((logGroup, index) => {
      logGroup.addSubscriptionFilter(
        `AlertListenerSubscription${logGroup.logGroupPhysicalName}`,
        {
          destination: new LambdaDestination(logListenerLambda),
          filterPattern: FilterPattern.literal(triggerPattern),
        },
      );
    });

    const tracebackLiteral = '"Traceback (most recent call last):"';

    props.exceptionAlertLogGroups.forEach((logGroup, index) => {
      logGroup.addSubscriptionFilter(
        `ExceptionListenerSubscription${logGroup.logGroupPhysicalName}`,
        {
          destination: new LambdaDestination(logListenerLambda),
          filterPattern: FilterPattern.literal(tracebackLiteral),
        },
      );
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    new Alarm(this, "AlertListenerServiceErrorAlarm", {
      metric: logListenerLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The alert listener service is returning errors.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "AlertListenerThrottleAlarm", {
        metric: logListenerLambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The alert listener service is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }
  }
}
