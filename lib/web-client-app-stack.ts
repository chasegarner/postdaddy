import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { ICertificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  Distribution,
  GeoRestriction,
  HttpVersion,
  SecurityPolicyProtocol,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { S3Origin } from "aws-cdk-lib/aws-cloudfront-origins";
import { ARecord, IHostedZone, RecordTarget } from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { Bucket } from "aws-cdk-lib/aws-s3";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";
import { RumConfig } from "./stage-config";

interface WebClientAppStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  baseApiEndpoint: string;
  authApiEndpoint: string;
  applicationSubdomain: string;
  stripePublishableKey: string;
  cloudfrontCertificate: ICertificate;
  hostedZone: IHostedZone;
  countryWhitelist: string[];
  rum: RumConfig;
}

export class WebClientAppStack extends Stack {
  constructor(scope: Construct, id: string, props: WebClientAppStackProps) {
    super(scope, id, props);

    const siteDomain = props.applicationSubdomain + "." + props.webDomainName;
    const deploymentBucket = new Bucket(this, "RpFrontendDeploymentBucket", {
      websiteIndexDocument: "index.html",
      publicReadAccess: true,
      blockPublicAccess: {
        blockPublicAcls: false,
        blockPublicPolicy: false,
        ignorePublicAcls: false,
        restrictPublicBuckets: false,
      },
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const distribution = new Distribution(this, "RpFrontendCloudfront", {
      defaultBehavior: {
        origin: new S3Origin(deploymentBucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      httpVersion: HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2018,
      certificate: props.cloudfrontCertificate,
      domainNames: [siteDomain],
      geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
      errorResponses: [
        {
          httpStatus: 404,
          responsePagePath: "/index.html",
          responseHttpStatus: 200,
        },
      ],
    });

    const record = new ARecord(this, "WebAppARecord", {
      recordName: siteDomain,
      zone: props.hostedZone,
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
    });

    new BucketDeployment(this, "SiteDeployment", {
      sources: [
        Source.asset("client/dist"),
        Source.jsonData("config.json", {
          main_endpoint: props.baseApiEndpoint,
          auth_endpoint: props.authApiEndpoint,
          stripe_publishable_key: props.stripePublishableKey,
          domain: props.webDomainName,
          rum: props.rum,
        }),
        Source.data(
          "robots.txt",
          props.stage === "prod"
            ? "User-agent: *\nDisallow:\n"
            : "User-agent: *\nDisallow: /\n"
        ),
      ],
      destinationBucket: deploymentBucket,
      distribution,
      distributionPaths: ["/*"],
    });
  }
}
