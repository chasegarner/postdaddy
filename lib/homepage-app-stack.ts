import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  CloudFrontWebDistribution,
  GeoRestriction,
} from "aws-cdk-lib/aws-cloudfront";
import { ARecord, CnameRecord, RecordTarget } from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { Bucket } from "aws-cdk-lib/aws-s3";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";
import { CertificateStack } from "./certificate-stack";

interface HomepageAppStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  baseApiEndpoint: string;
  authApiEndpoint: string;
  paymentApiEndpoint: string;
  certificateStack: CertificateStack;
  countryWhitelist: string[];
}

export class HomepageAppStack extends Stack {
  constructor(scope: Construct, id: string, props: HomepageAppStackProps) {
    super(scope, id, props);

    const deploymentBucket = new Bucket(this, "RpHomepageDeploymentBucket", {
      websiteIndexDocument: "index.html",
      websiteErrorDocument: "index.html",
      publicReadAccess: true,
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Change for production
    });

    const distribution = new CloudFrontWebDistribution(
      this,
      "RpHomepageCloudfront",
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
          aliases: [props.webDomainName],
          props: {
            acmCertificateArn:
              props.certificateStack.cloudfrontCertificate.certificateArn,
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

    new ARecord(this, "HomepageARecord", {
      zone: props.certificateStack.hostedZone,
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
    });

    new CnameRecord(this, "HomepageWwwCnameRecord", {
      zone: props.certificateStack.hostedZone,
      domainName: props.webDomainName,
      recordName: "www",
    });

    new BucketDeployment(this, "HomepageSiteDeployment", {
      sources: [
        Source.asset("home/dist"),
        Source.jsonData("config.json", {
          main_endpoint: props.baseApiEndpoint,
          auth_endpoint: props.authApiEndpoint,
          payment_endpoint: props.paymentApiEndpoint,
          domain: props.webDomainName,
        }),
      ],
      destinationBucket: deploymentBucket,
      distribution,
      distributionPaths: ["/*"],
    });
  }
}
