import { Stack, StackProps } from "aws-cdk-lib";
import { Alarm, Metric, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { IHostedZone } from "aws-cdk-lib/aws-route53";
import { ConfigurationSet, EmailIdentity, Identity } from "aws-cdk-lib/aws-ses";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";

interface Props extends StackProps {
  stage: string;
  hostedZone: IHostedZone;
  highPriorityAlertTopic: ITopic;
}

export class EmailConfigStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    new EmailIdentity(this, "EmailSenderIdentity", {
      identity: Identity.publicHostedZone(props.hostedZone),
    });

    const alarmAction = new SnsAction(props.highPriorityAlertTopic);

    new Alarm(this, "BounceRateAlarm", {
      metric: new Metric({
        namespace: "AWS/SES",
        metricName: "Reputation.BounceRate",
        statistic: "Average",
      }),
      threshold: 0.05,
      evaluationPeriods: 1,
      alarmDescription: "The SES email bounce rate is higher than 5%.",
      treatMissingData: TreatMissingData.IGNORE,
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
      treatMissingData: TreatMissingData.IGNORE,
    }).addAlarmAction(alarmAction);

    new ConfigurationSet(this, "ConfirmEmailAddressEmailConfigSet", {
      configurationSetName: "ConfirmEmailAddress",
      reputationMetrics: true,
    });
    new ConfigurationSet(this, "ConfirmEmailAddressChangeEmailConfigSet", {
      configurationSetName: "ConfirmEmailAddressChange",
      reputationMetrics: true,
    });
    new ConfigurationSet(this, "PasswordResetEmailConfigSet", {
      configurationSetName: "PasswordReset",
      reputationMetrics: true,
    });
  }
}
