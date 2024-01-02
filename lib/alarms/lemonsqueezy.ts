import { Duration } from "aws-cdk-lib";
import {
  Alarm,
  MathExpression,
  Metric,
  TreatMissingData,
} from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { ILogGroup } from "aws-cdk-lib/aws-logs";
import { Construct } from "constructs";

type ExternalMetricEndpoint = {
  friendlyName: string;
  endpoint: string;
  method: string;
};

const knownLemonsqueezyEndpoints: ExternalMetricEndpoint[] = [
  {
    friendlyName: "UpdateCustomer",
    endpoint: "/v1/customers/<customer_id>",
    method: "PATCH",
  },
  {
    friendlyName: "CreateSubscriptionCheckout",
    endpoint: "/v1/checkouts",
    method: "POST",
  },
  {
    friendlyName: "UpdateSubscription",
    endpoint: "/v1/subscriptions/<subscription_id>",
    method: "PATCH",
  },
  {
    friendlyName: "GetSubscription",
    endpoint: "/v1/subscriptions/<subscription_id>",
    method: "GET",
  },
  {
    friendlyName: "GetPriceDataForVariant",
    endpoint: "/v1/variants/<variant_id>?include=price-model",
    method: "GET",
  },
];

export function addLemonsqueezyAlarms(
  construct: Construct,
  alarmAction: SnsAction,
  serviceName: string,
  logGroup: ILogGroup,
) {
  const logGroupName = logGroup
    .logGroupPhysicalName()
    .replace(/^\/aws\/lambda\//, "");

  const failureMetrics = knownLemonsqueezyEndpoints.map((endpoint, index) => ({
    [`failureMetric${index}`]: new Metric({
      namespace: "PostDaddy",
      metricName: "Failure",
      dimensionsMap: {
        MethodName: endpoint.friendlyName,
        ExternalDependency: "LemonSqueezy",
        Endpoint: endpoint.endpoint,
        HttpMethod: endpoint.method,
        ServiceName: serviceName,
        ServiceType: "AWS::Lambda::Function",
        LogGroup: logGroupName,
      },
      statistic: "Sum",
    }),
  }));

  const transientFailureMetrics = knownLemonsqueezyEndpoints.map(
    (endpoint, index) => ({
      [`transientFailureMetric${index}`]: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: {
          MethodName: endpoint.friendlyName,
          ExternalDependency: "LemonSqueezy",
          Endpoint: endpoint.endpoint,
          HttpMethod: endpoint.method,
          ServiceName: serviceName,
          ServiceType: "AWS::Lambda::Function",
          LogGroup: logGroupName,
        },
        statistic: "Sum",
      }),
    }),
  );

  const failureExpression = new MathExpression({
    expression: "SUM(METRICS())",
    usingMetrics: Object.assign({}, ...failureMetrics),
    period: Duration.minutes(1),
  });

  const transientFailureExpression = new MathExpression({
    expression: "SUM(METRICS())",
    usingMetrics: Object.assign({}, ...transientFailureMetrics),
    period: Duration.minutes(1),
  });

  const failureAlarmName = `LemonSqueezy${serviceName}FailureAlarm`;
  new Alarm(construct, failureAlarmName, {
    alarmName: failureAlarmName,
    alarmDescription: `Fires when a Lemon Squeezy API call in ${serviceName} fails non-transiently.`,
    metric: failureExpression,
    threshold: 1,
    evaluationPeriods: 1,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(alarmAction);

  const transientFailureAlarmName = `LemonSqueezy${serviceName}TransientFailureAlarm`;
  new Alarm(construct, transientFailureAlarmName, {
    alarmName: transientFailureAlarmName,
    alarmDescription: `Fires when a(n) Lemon Squeezy API call in ${serviceName} fails transiently too often.`,
    metric: transientFailureExpression,
    threshold: 3,
    evaluationPeriods: 3,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(alarmAction);
}
