import { Stack, StackProps } from "aws-cdk-lib";
import { CfnWebACL } from "aws-cdk-lib/aws-wafv2";
import { Construct } from "constructs";
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
}

// NOTE: This stack should always be created in us-east-1 because it uses CloudFront as the scope
export class WafStack extends Stack {
  webAclId: string;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const apiWafAcl = new CfnWebACL(this, "ApiWafAcl", {
      defaultAction: {
        allow: {},
      },
      scope: "CLOUDFRONT",
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: "WafRuleAggregate",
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
            metricName: "ApiRateLimitWafRule",
          },
          statement: {
            rateBasedStatement: {
              limit: 500,
              aggregateKeyType: "IP",
            },
          },
        },
      ],
    });

    this.webAclId = apiWafAcl.attrArn;
  }
}
