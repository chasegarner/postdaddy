import { Stack, StackProps } from "aws-cdk-lib";
import { ICertificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  Distribution,
  GeoRestriction,
  HttpVersion,
  SecurityPolicyProtocol,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { S3StaticWebsiteOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import { ARecord, IHostedZone, RecordTarget } from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { Bucket, RedirectProtocol } from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";

interface Props extends StackProps {
  webDomainName: string;
  applicationSubdomain: string;
  cloudfrontCertificate: ICertificate;
  hostedZone: IHostedZone;
  countryWhitelist: string[];
}

export class DowntimeRedirectStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    const siteDomain = props.applicationSubdomain + "." + props.webDomainName;
    const deploymentBucket = new Bucket(this, "RpFrontendDeploymentBucket", {
      websiteRedirect: {
        hostName: "postdaddy.com",
        protocol: RedirectProtocol.HTTPS,
      },
    });

    const distribution = new Distribution(this, "RpFrontendCloudfront", {
      defaultBehavior: {
        origin: new S3StaticWebsiteOrigin(deploymentBucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      httpVersion: HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2018,
      certificate: props.cloudfrontCertificate,
      domainNames: [siteDomain],
      geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
    });

    new ARecord(this, "WebAppARecord", {
      recordName: siteDomain,
      zone: props.hostedZone,
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
    });
  }
}
