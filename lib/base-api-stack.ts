import { CorsHttpMethod, HttpApi } from "@aws-cdk/aws-apigatewayv2-alpha";
import { Stack, StackProps, Tags } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import { ARecord, IHostedZone, RecordTarget } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";
import { AuthorizerServiceStack } from "./authorizer-service-stack";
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
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { StageName } from "./types";

interface BaseApiStackProps extends StackProps {
  webDomainName: string;
  certificate: Certificate;
  stage: StageName;
  authorizerServiceStack: AuthorizerServiceStack;
  hostedZone: IHostedZone;
  countryWhitelist: string[];
  originVerifyToken: string;
  webAclId: string | undefined;
}

export class BaseApiStack extends Stack {
  api: HttpApi;
  constructor(scope: Construct, id: string, props: BaseApiStackProps) {
    super(scope, id, props);

    const debugOrigins =
      props.stage !== "prod"
        ? [
            "http://postdaddy.internal:8080",
            "http://app.postdaddy.internal:8081",
          ]
        : [];

    this.api = new HttpApi(this, "RedditPostSchedulerHttpApi", {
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
        allowOrigins: [
          `https://${props.webDomainName}`,
          `https://app.${props.webDomainName}`,
          ...debugOrigins,
        ],
        allowCredentials: true,
      },
      defaultAuthorizer: props.authorizerServiceStack.makeAuthorizer("main"),
      createDefaultStage: true,
    });

    if (props.stage === "localstack") {
      Tags.of(this.api).add("_custom_id_", "postdaddy");
    }

    const apiEndpointDomain = this.api
      .url!.replace("https://", "")
      .replace("/", "");

    const distribution = new Distribution(this, "MainApiDistribution", {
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
      domainNames: [`api.${props.webDomainName}`],
      geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
      webAclId: props.webAclId,
    });

    if (props.stage !== "localstack") {
      // Must also add an A alias record pointing to API endpoint
      new ARecord(this, "ApiARecord", {
        target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
        recordName: `api.${props.webDomainName}`,
        zone: props.hostedZone,
      });
    }
  }
}
