import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  CloudFrontWebDistribution,
  GeoRestriction,
} from "aws-cdk-lib/aws-cloudfront";
import { ARecord, CnameRecord, RecordTarget } from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { Bucket, ReplaceKey } from "aws-cdk-lib/aws-s3";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";
import { FixedResourceStack } from "./fixed-resource-stack";

interface HomepageAppStackProps extends StackProps {
  stage: string;
  domain: string;
  fixedResourceStack: FixedResourceStack;
}

export class HomepageAppStack extends Stack {
  constructor(scope: Construct, id: string, props: HomepageAppStackProps) {
    super(scope, id, props);

    const siteDomain = props.domain;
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
        geoRestriction: GeoRestriction.allowlist("US"),
        // loggingConfig TODO before production
        viewerCertificate: {
          aliases: [siteDomain],
          props: {
            acmCertificateArn:
              props.fixedResourceStack.endpointCertificate.certificateArn,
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
      zone: props.fixedResourceStack.hostedZone,
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
    });

    new CnameRecord(this, "HomepageWwwCnameRecord", {
      zone: props.fixedResourceStack.hostedZone,
      domainName: props.domain,
      recordName: "www",
    });

    new BucketDeployment(this, "HomepageSiteDeployment", {
      sources: [Source.asset("home/dist")],
      destinationBucket: deploymentBucket,
      distribution,
      distributionPaths: ["/*"],
    });
  }
}
