import { Stack, StackProps } from "aws-cdk-lib";
import { CfnWebACL } from "aws-cdk-lib/aws-wafv2";
import { Construct } from "constructs";
import { StageName } from "./types";
import { Alarm, Metric, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Topic } from "aws-cdk-lib/aws-sns";

interface Props extends StackProps {
  stage: StageName;
}

// NOTE: This stack should always be created in us-east-1 because it uses CloudFront as the scope
export class WafStack extends Stack {
  webAclId: string;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const wafRuleName = "MainApiRateLimit";
    const aggregateMetricName = "MainApiRules";

    const apiWafAcl = new CfnWebACL(this, `${wafRuleName}WafAcl`, {
      name: wafRuleName,
      defaultAction: {
        allow: {},
      },
      scope: "CLOUDFRONT",
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: aggregateMetricName,
        sampledRequestsEnabled: true,
      },
      rules: [
        {
          name: "ApiRateLimit",
          priority: 0,
          action: {
            block: {},
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            sampledRequestsEnabled: true,
            metricName: "MainApiIpRateLimit",
          },
          statement: {
            rateBasedStatement: {
              limit: 1000,
              aggregateKeyType: "IP",
            },
          },
        },
      ],
    });

    this.webAclId = apiWafAcl.attrArn;

    const blockedRequestsMetric = new Metric({
      namespace: "AWS/WAFV2",
      metricName: "BlockedRequests",
      dimensionsMap: {
        Rule: aggregateMetricName,
        WebACL: wafRuleName,
      },
      statistic: "Sum",
    });

    const alarmTopic = new Topic(this, "WafAlarmTopic", {
      topicName: "WafAlarmTopic",
    });

    const alarmAction = new SnsAction(alarmTopic);
    const alarmName = `${wafRuleName}Alarm`;

    new Alarm(this, alarmName, {
      alarmName,
      alarmDescription:
        "Fires when a WAF rule starts blocking requests from the main APIs.",
      metric: blockedRequestsMetric,
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
