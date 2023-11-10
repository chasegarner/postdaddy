import { CorsHttpMethod, HttpApi } from "@aws-cdk/aws-apigatewayv2-alpha";
import { Stack, StackProps, Tags } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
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
import { Construct } from "constructs";
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { StageName } from "./types";

interface HooksApiStackProps extends StackProps {
  webDomainName: string;
  certificate: Certificate;
  stage: StageName;
  hostedZone: IHostedZone;
  countryWhitelist: string[];
  originVerifyToken: string;
  authorizerServiceStack: AuthorizerServiceStack;
}

export class HooksApiStack extends Stack {
  api: HttpApi;
  constructor(scope: Construct, id: string, props: HooksApiStackProps) {
    super(scope, id, props);

    const debugOrigins =
      props.stage !== "prod"
        ? [
            "http://postdaddy.internal:8080",
            "http://app.postdaddy.internal:8081",
          ]
        : [];

    this.api = new HttpApi(this, "HooksHttpApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-csrf",
          "x-id",
          "x-as",
          "x-context",
          "x-spoof",
          "x-origin-verify",
        ],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.PUT,
        ],
        allowOrigins: [`https://app.${props.webDomainName}`, ...debugOrigins],
        allowCredentials: true,
      },
      defaultAuthorizer:
        props.authorizerServiceStack.makeOriginAuthorizer("HooksApiAuthorizer"),
    });

    if (props.stage === "localstack") {
      Tags.of(this.api).add("_custom_id_", "hooks");
    }

    const apiEndpointDomain = this.api
      .url!.replace("https://", "")
      .replace("/", "");

    const distribution = new Distribution(this, "HooksApiDistribution", {
      defaultBehavior: {
        origin: new HttpOrigin(apiEndpointDomain, {
          protocolPolicy: OriginProtocolPolicy.HTTPS_ONLY,
          customHeaders: {
            "x-origin-verify": props.originVerifyToken,
          },
        }),
        allowedMethods: AllowedMethods.ALLOW_ALL,
        cachePolicy: CachePolicy.CACHING_DISABLED,
        viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      },
      certificate: props.certificate,
      httpVersion: HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2018,
      domainNames: [`hooks.${props.webDomainName}`],
      geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
    });

    if (props.stage !== "localstack") {
      // Must also add an A alias record pointing to API endpoint
      new ARecord(this, "HooksApiARecord", {
        target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
        recordName: `hooks.${props.webDomainName}`,
        zone: props.hostedZone,
      });
    }
  }
}
