import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  CloudFrontWebDistribution,
  GeoRestriction,
} from "aws-cdk-lib/aws-cloudfront";
import { ARecord, IHostedZone, RecordTarget } from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { Bucket } from "aws-cdk-lib/aws-s3";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";
import { RumConfig } from "./stage-config";

interface WebClientAppStackProps extends StackProps {
  webDomainName: string;
  baseApiEndpoint: string;
  authApiEndpoint: string;
  paymentApiEndpoint: string;
  applicationSubdomain: string;
  stripePublishableKey: string;
  cloudfrontCertificateArn: string;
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
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Change for production
    });

    const distribution = new CloudFrontWebDistribution(
      this,
      "RpFrontendCloudfront",
      {
        originConfigs: [
          {
            s3OriginSource: { s3BucketSource: deploymentBucket },
            behaviors: [{ isDefaultBehavior: true }],
          },
        ],
        geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
        // loggingConfig TODO before production
        viewerCertificate: {
          aliases: [siteDomain],
          props: {
            acmCertificateArn: props.cloudfrontCertificateArn,
            sslSupportMethod: "sni-only",
          },
        },
        errorConfigurations: [
          {
            errorCode: 403,
            responsePagePath: "/index.html",
            responseCode: 200,
          },
        ],
      }
    );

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
          payment_endpoint: props.paymentApiEndpoint,
          stripe_publishable_key: props.stripePublishableKey,
          domain: props.webDomainName,
          rum: props.rum,
        }),
      ],
      destinationBucket: deploymentBucket,
      distribution,
      distributionPaths: ["/*"],
    });
  }
}
