import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { CfnAppMonitor } from "aws-cdk-lib/aws-rum";
import { Construct } from "constructs";
import { IdentityPool } from "@aws-cdk/aws-cognito-identitypool-alpha";
import { Effect, PolicyStatement } from "aws-cdk-lib/aws-iam";
import { Alarm, Metric, Unit } from "aws-cdk-lib/aws-cloudwatch";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
  webDomainName: string;
  alarmTopic: ITopic;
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
      }),
    );

    const rumMonitor = new CfnAppMonitor(this, "ApplicationRumMonitor", {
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

    const alarmAction = new SnsAction(props.alarmTopic);

    if (props.stage === "prod") {
      // JavaScript Errors, alarms on >= 3%
      const rumErrorMetric = new Metric({
        namespace: "AWS/RUM",
        metricName: "JsErrorCount",
        dimensionsMap: {
          application_name: rumMonitor.name,
        },
        unit: Unit.COUNT,
      });

      new Alarm(this, "ClientJavaScriptErrorAlarm", {
        alarmDescription:
          "Trigger if JavaScript errors are greater than or equal to 3%",
        metric: rumErrorMetric,
        threshold: 0.03,
        evaluationPeriods: 1,
        datapointsToAlarm: 1,
      }).addAlarmAction(alarmAction);

      // Long Navigation/Load Times (>8s), alarms on >= 5%
      const rumFrustratedMetric = new Metric({
        namespace: "AWS/RUM",
        metricName: "NavigationFrustratedCount",
        dimensionsMap: {
          application_name: rumMonitor.name,
        },
        unit: Unit.COUNT,
      });

      new Alarm(this, "ClientNavigationFrustratedAlarm", {
        alarmDescription:
          "Trigger if Navigation Frustrated events are greater than or equal to 5%",
        metric: rumFrustratedMetric,
        threshold: 0.05,
        evaluationPeriods: 1,
        datapointsToAlarm: 1,
      }).addAlarmAction(alarmAction);

      // Server errors, alarms on >= 5%
      const common500Errors = [500, 501, 502, 503, 504];

      for (const statusCode of common500Errors) {
        const httpErrorMetric = new Metric({
          namespace: "AWS/RUM",
          metricName: "HttpStatusCodeCount",
          dimensionsMap: {
            application_name: rumMonitor.name,
            "event_details.response.status": statusCode.toString(),
            event_type: "http",
          },
          unit: Unit.COUNT,
        });

        new Alarm(this, `ClientHttpServerError${statusCode}Alarm`, {
          alarmDescription: `Trigger if ${statusCode} errors are greater than or equal to 5%`,
          metric: httpErrorMetric,
          threshold: 0.05,
          evaluationPeriods: 1,
          datapointsToAlarm: 1,
        }).addAlarmAction(alarmAction);
      }

      const common400Errors = [400, 401, 403, 404];

      for (const statusCode of common400Errors) {
        const httpErrorMetric = new Metric({
          namespace: "AWS/RUM",
          metricName: "HttpStatusCodeCount",
          dimensionsMap: {
            application_name: rumMonitor.name,
            "event_details.response.status": statusCode.toString(),
            event_type: "http",
          },
          unit: Unit.COUNT,
        });

        new Alarm(this, `ClientHttpClientError${statusCode}Alarm`, {
          alarmDescription: `Trigger if ${statusCode} errors are greater than or equal to 10%`,
          metric: httpErrorMetric,
          threshold: 0.1,
          evaluationPeriods: 1,
          datapointsToAlarm: 1,
        }).addAlarmAction(alarmAction);
      }

      // Too much data going into RUM
      const rumPayloadSizeMetric = new Metric({
        namespace: "AWS/RUM",
        metricName: "RumEventPayloadSize",
        dimensionsMap: {
          application_name: rumMonitor.name,
        },
        unit: Unit.BYTES,
        period: Duration.hours(1),
        statistic: "SampleCount",
      });

      new Alarm(this, "ClientRumEventPayloadSizeAlarm", {
        alarmDescription:
          "Trigger if there are over 4167 events per hour (~100k/day) for 3 consecutive hours",
        metric: rumPayloadSizeMetric,
        threshold: 4167,
        evaluationPeriods: 3,
        datapointsToAlarm: 3,
      }).addAlarmAction(alarmAction);
    }
  }
}
