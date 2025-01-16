import {
  CorsHttpMethod,
  HttpApi,
  HttpMethod,
  HttpNoneAuthorizer,
} from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { AttributeType, BillingMode, Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { ILogGroup, LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { Construct } from "constructs";
import * as path from "path";
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  GeoRestriction,
  HttpVersion,
  OriginProtocolPolicy,
  OriginRequestPolicy,
  SecurityPolicyProtocol,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { HttpOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import { ARecord, IHostedZone, RecordTarget } from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";

interface Props extends StackProps {
  webDomainName: string;
  baseApiEndpoint: string;
  certificate: Certificate;
  hostedZone: IHostedZone;
  countryWhitelist: string[];
}

export class DowntimeApiServiceStack extends Stack {
  logGroup: ILogGroup;
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const emailNotificationTable = new Table(this, "EmailNotificationTable", {
      partitionKey: { name: "email", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
      deletionProtection: true,
    });

    const lambda = new DockerImageFunction(this, "DowntimeApiLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "../..", "services"),
        {
          cmd: ["record_email.app.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        NOTIFICATION_EMAIL_TABLE_NAME: emailNotificationTable.tableName,
      },
      timeout: Duration.seconds(10),
      tracing: Tracing.ACTIVE,
      logFormat: "JSON",
    });
    this.logGroup = new LogGroup(this, "DowntimeApiLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    emailNotificationTable.grant(lambda, "dynamodb:PutItem");

    const lambdaIntegration = new HttpLambdaIntegration(
      "DowntimeApiServiceHttpIntegration",
      lambda,
    );

    const api = new HttpApi(this, "DowntimeHttpApi", {
      corsPreflight: {
        allowHeaders: ["Authorization", "Content-Type"],
        allowMethods: [CorsHttpMethod.POST],
        allowOrigins: [
          `https://${props.webDomainName}`,
          "http://postdaddy.internal:8080",
        ],
      },
      defaultAuthorizer: new HttpNoneAuthorizer(),
      createDefaultStage: true,
    });

    api.addRoutes({
      path: "/{proxy+}",
      integration: lambdaIntegration,
      methods: [HttpMethod.OPTIONS, HttpMethod.POST],
    });

    const apiEndpointDomain = api.url!.replace("https://", "").replace("/", "");

    const distribution = new Distribution(this, "DowntimeMainApiDistribution", {
      defaultBehavior: {
        origin: new HttpOrigin(apiEndpointDomain, {
          protocolPolicy: OriginProtocolPolicy.HTTPS_ONLY,
        }),
        allowedMethods: AllowedMethods.ALLOW_ALL,
        cachePolicy: CachePolicy.CACHING_DISABLED,
        viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      },
      certificate: props.certificate,
      httpVersion: HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2018,
      domainNames: [`api.${props.webDomainName}`],
      geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
    });

    new ARecord(this, "DowntimeApiARecord", {
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
      recordName: `api.${props.webDomainName}`,
      zone: props.hostedZone,
    });
  }
}
