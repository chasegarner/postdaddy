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

const knownActiveCampaignEndpoints: ExternalMetricEndpoint[] = [
  {
    friendlyName: "CreateContact",
    endpoint: "/api/3/contacts",
    method: "POST",
  },
  {
    friendlyName: "UpdateContact",
    endpoint: "/api/3/contacts/<contact_id>",
    method: "PUT",
  },
  {
    friendlyName: "GetContactByEmailAddress",
    endpoint: "/api/3/contacts?email=<email_address>",
    method: "GET",
  },
  {
    friendlyName: "DeleteContact",
    endpoint: "/api/3/contacts/<contact_id>",
    method: "DELETE",
  },
  {
    friendlyName: "UpdateListStatusForContact",
    endpoint: "/api/3/contactLists",
    method: "POST",
  },
  {
    friendlyName: "GetLists",
    endpoint: "/api/3/lists",
    method: "GET",
  },
  {
    friendlyName: "CreateCustomField",
    endpoint: "/api/3/fields",
    method: "POST",
  },
  {
    friendlyName: "DeleteCustomField",
    endpoint: "/api/3/fields/<custom_field_id>",
    method: "DELETE",
  },
  {
    friendlyName: "AddFieldToList",
    endpoint: "/api/3/fieldRels",
    method: "POST",
  },
  {
    friendlyName: "DeleteFieldFromList",
    endpoint: "/api/3/fieldRels/<relationship_id>",
    method: "DELETE",
  },
];

export function addActiveCampaignAlarms(
  construct: Construct,
  alarmAction: SnsAction,
  serviceName: string,
  logGroup: ILogGroup,
) {
  const logGroupName = logGroup
    .logGroupPhysicalName()
    .replace(/^\/aws\/lambda\//, "");

  const failureMetrics = knownActiveCampaignEndpoints.map(
    (endpoint, index) => ({
      [`failureMetric${index}`]: new Metric({
        namespace: "PostDaddy",
        metricName: "Failure",
        dimensionsMap: {
          MethodName: endpoint.friendlyName,
          ExternalDependency: "ActiveCampaign",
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

  const transientFailureMetrics = knownActiveCampaignEndpoints.map(
    (endpoint, index) => ({
      [`transientFailureMetric${index}`]: new Metric({
        namespace: "PostDaddy",
        metricName: "TransientFailure",
        dimensionsMap: {
          MethodName: endpoint.friendlyName,
          ExternalDependency: "ActiveCampaign",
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

  const failureAlarmName = `ActiveCampaign${serviceName}FailureAlarm`;
  new Alarm(construct, failureAlarmName, {
    alarmName: failureAlarmName,
    alarmDescription: `Fires when an ActiveCampaign API call in ${serviceName} fails non-transiently.`,
    metric: failureExpression,
    threshold: 1,
    evaluationPeriods: 1,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(alarmAction);

  const transientFailureAlarmName = `ActiveCampaign${serviceName}TransientFailureAlarm`;
  new Alarm(construct, transientFailureAlarmName, {
    alarmName: transientFailureAlarmName,
    alarmDescription: `Fires when a(n) ActiveCampaign API call in ${serviceName} fails transiently too often.`,
    metric: transientFailureExpression,
    threshold: 3,
    evaluationPeriods: 3,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  }).addAlarmAction(alarmAction);
}
