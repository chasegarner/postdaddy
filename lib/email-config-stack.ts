import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, Metric, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { AttributeType, BillingMode, Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { IPublicHostedZone } from "aws-cdk-lib/aws-route53";
import {
  CfnConfigurationSetEventDestination,
  ConfigurationSet,
  EmailIdentity,
  Identity,
} from "aws-cdk-lib/aws-ses";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { LambdaSubscription } from "aws-cdk-lib/aws-sns-subscriptions";
import { Construct } from "constructs";
import path = require("path");
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
  hostedZone: IPublicHostedZone;
  alarmTopic: ITopic;
}

export class EmailConfigStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    new EmailIdentity(this, "EmailSenderIdentity", {
      identity: Identity.publicHostedZone(props.hostedZone),
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    if (props.stage === "prod") {
      new Alarm(this, "BounceRateAlarm", {
        metric: new Metric({
          namespace: "AWS/SES",
          metricName: "Reputation.BounceRate",
          statistic: "Average",
        }),
        threshold: 0.05,
        evaluationPeriods: 1,
        alarmDescription: "The SES email bounce rate is higher than 5%.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);

      new Alarm(this, "ComplaintRateAlarm", {
        metric: new Metric({
          namespace: "AWS/SES",
          metricName: "Reputation.ComplaintRate",
          statistic: "Average",
        }),
        threshold: 0.001,
        evaluationPeriods: 1,
        alarmDescription: "The SES complaint rate is higher than 1%.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    const confirmEmailConfigurationSet = new ConfigurationSet(
      this,
      "ConfirmEmailAddressEmailConfigSet",
      {
        configurationSetName: "ConfirmEmailAddress",
        reputationMetrics: true,
      },
    );
    const confirmEmailChangeConfigurationSet = new ConfigurationSet(
      this,
      "ConfirmEmailAddressChangeEmailConfigSet",
      {
        configurationSetName: "ConfirmEmailAddressChange",
        reputationMetrics: true,
      },
    );
    const passwordResetEmailConfigurationSet = new ConfigurationSet(
      this,
      "PasswordResetEmailConfigSet",
      {
        configurationSetName: "PasswordReset",
        reputationMetrics: true,
      },
    );
    const notificationEmailConfigurationSet = new ConfigurationSet(
      this,
      "NotificationEmailConfigSet",
      {
        configurationSetName: "Notification",
        reputationMetrics: true,
      },
    );

    const bounceComplaintTable = new Table(this, "BounceComplaintTable", {
      partitionKey: { name: "email", type: AttributeType.STRING },
      sortKey: { name: "timestamp", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      deletionProtection: true,
    });

    const bounceComplaintTopic = new Topic(this, "BounceComplaintTopic");

    new CfnConfigurationSetEventDestination(
      this,
      "ConfirmEmailAddressBounceComplaintNotifications",
      {
        configurationSetName: confirmEmailConfigurationSet.configurationSetName,
        eventDestination: {
          matchingEventTypes: ["bounce", "complaint"],
          enabled: true,
          snsDestination: {
            topicArn: bounceComplaintTopic.topicArn,
          },
        },
      },
    );

    new CfnConfigurationSetEventDestination(
      this,
      "ConfirmEmailChangeBounceComplaintNotifications",
      {
        configurationSetName:
          confirmEmailChangeConfigurationSet.configurationSetName,
        eventDestination: {
          matchingEventTypes: ["bounce", "complaint"],
          enabled: true,
          snsDestination: {
            topicArn: bounceComplaintTopic.topicArn,
          },
        },
      },
    );

    new CfnConfigurationSetEventDestination(
      this,
      "PasswordResetEmailBounceComplaintNotifications",
      {
        configurationSetName:
          passwordResetEmailConfigurationSet.configurationSetName,
        eventDestination: {
          matchingEventTypes: ["bounce", "complaint"],
          enabled: true,
          snsDestination: {
            topicArn: bounceComplaintTopic.topicArn,
          },
        },
      },
    );

    new CfnConfigurationSetEventDestination(
      this,
      "NotificationEmailBounceComplaintNotifications",
      {
        configurationSetName:
          notificationEmailConfigurationSet.configurationSetName,
        eventDestination: {
          matchingEventTypes: ["bounce", "complaint"],
          enabled: true,
          snsDestination: {
            topicArn: bounceComplaintTopic.topicArn,
          },
        },
      },
    );

    const lambda = new DockerImageFunction(
      this,
      "BounceComplaintHandlerLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["bounce.app.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          BOUNCE_COMPLAINT_TABLE_NAME: bounceComplaintTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "EmailBounceComplaintHandler",
        },
        timeout: Duration.seconds(5),
        tracing: Tracing.ACTIVE,
        logFormat: "JSON",
      },
    );
    new LogGroup(this, "BounceComplaintHandlerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    bounceComplaintTable.grant(
      lambda,
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
    );

    bounceComplaintTopic.addSubscription(new LambdaSubscription(lambda));

    new Alarm(this, "BounceComplaintHandlerErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The email bounce/complaint handler is returning errors.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "BounceComplaintHandlerThrottleAlarm", {
        metric: lambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription:
          "The email bounce/complaint handler is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }
  }
}
