import { Stack, StackProps } from "aws-cdk-lib";
import { CfnAppMonitor } from "aws-cdk-lib/aws-rum";
import { Construct } from "constructs";
import { IdentityPool } from "@aws-cdk/aws-cognito-identitypool-alpha";
import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";

interface Props extends StackProps {
  webDomainName: string;
}

export class RumMonitorStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const pool = new IdentityPool(this, "RumIdentityPool", {
      allowUnauthenticatedIdentities: true,
    });

    pool.unauthenticatedRole.addToPrincipalPolicy(
      new PolicyStatement({
        effect: Effect.ALLOW,
        actions: ["rum:PutRumEvents"],
        resources: ["*"],
      })
    );

    new CfnAppMonitor(this, "ApplicationRumMonitor", {
      domain: "app." + props.webDomainName,
      name: "PostDaddyWebApp",
      appMonitorConfiguration: {
        allowCookies: true,
        enableXRay: true,
        sessionSampleRate: 1,
        telemetries: ["errors", "performance", "http"],
        identityPoolId: pool.identityPoolId,
        guestRoleArn: pool.unauthenticatedRole.roleArn,
      },
    });
  }
}
