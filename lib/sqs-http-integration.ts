import {
  HttpIntegrationType,
  HttpRouteIntegrationBindOptions,
  HttpRouteIntegrationConfig,
  HttpRouteIntegration,
  ParameterMapping,
  PayloadFormatVersion,
  HttpIntegrationSubtype,
  IntegrationCredentials,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import {
  Effect,
  PolicyDocument,
  PolicyStatement,
  Role,
  ServicePrincipal,
} from "aws-cdk-lib/aws-iam";
import { IQueue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";

export interface SqsSendMessageIntegrationProps {
  readonly queue: IQueue;
  readonly messageAttributeMapping?: any;
}

export class SqsSendMessageIntegration extends HttpRouteIntegration {
  public readonly role: Role;
  private readonly queue: IQueue;
  constructor(
    scope: Construct,
    id: string,
    private readonly props: SqsSendMessageIntegrationProps,
  ) {
    super(id);

    const sqsWritePolicyStatement = new PolicyDocument();
    sqsWritePolicyStatement.addStatements(
      new PolicyStatement({
        effect: Effect.ALLOW,
        actions: ["sqs:SendMessage"],
        resources: [props.queue.queueArn],
      }),
    );

    this.role = new Role(scope, "SqsSendMessageIntegrationRole", {
      assumedBy: new ServicePrincipal("apigateway.amazonaws.com"),
      inlinePolicies: {
        WriteToSqsPolicy: sqsWritePolicyStatement,
      },
    });
    this.queue = props.queue;
  }

  public bind(_: HttpRouteIntegrationBindOptions): HttpRouteIntegrationConfig {
    const mapping = new ParameterMapping()
      .custom("QueueUrl", this.queue.queueUrl)
      .custom("MessageBody", "$request.body");

    if (this.props.messageAttributeMapping) {
      mapping.custom(
        "MessageAttributes",
        JSON.stringify(this.props.messageAttributeMapping),
      );
    }

    return {
      payloadFormatVersion: PayloadFormatVersion.VERSION_1_0,
      type: HttpIntegrationType.AWS_PROXY,
      parameterMapping: mapping,
      subtype: HttpIntegrationSubtype.SQS_SEND_MESSAGE,
      credentials: IntegrationCredentials.fromRole(this.role),
    };
  }
}
