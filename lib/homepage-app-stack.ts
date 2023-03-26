import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  Distribution,
  GeoRestriction,
  HttpVersion,
  SecurityPolicyProtocol,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { S3Origin } from "aws-cdk-lib/aws-cloudfront-origins";
import {
  ARecord,
  CnameRecord,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { Bucket } from "aws-cdk-lib/aws-s3";
import {
  BucketDeployment,
  ISource,
  Source,
} from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";

interface HomepageAppStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  baseApiEndpoint: string;
  authApiEndpoint: string;
  hostedZone: IHostedZone;
  cloudfrontCertificate: Certificate;
  countryWhitelist: string[];
}

export class HomepageAppStack extends Stack {
  constructor(scope: Construct, id: string, props: HomepageAppStackProps) {
    super(scope, id, props);

    const deploymentBucket = new Bucket(this, "RpHomepageDeploymentBucket", {
      websiteIndexDocument: "index.html",
      publicReadAccess: true,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const distribution = new Distribution(this, "RpHomepageCloudfront", {
      defaultBehavior: {
        origin: new S3Origin(deploymentBucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      },
      httpVersion: HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2018,
      certificate: props.cloudfrontCertificate,
      domainNames: [props.webDomainName],
      geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
      errorResponses: [
        {
          httpStatus: 404,
          responsePagePath: "/not-found/index.html",
          responseHttpStatus: 404,
        },
      ],
    });

    new ARecord(this, "HomepageARecord", {
      zone: props.hostedZone,
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
    });

    new CnameRecord(this, "HomepageWwwCnameRecord", {
      zone: props.hostedZone,
      domainName: props.webDomainName,
      recordName: "www",
    });

    let sources: ISource[];

    if (props.stage === "prod") {
      sources = [Source.asset("home/public")];
    } else {
      sources = [Source.asset("home/public-beta")];
    }

    new BucketDeployment(this, "HomepageSiteDeployment", {
      sources: sources,
      destinationBucket: deploymentBucket,
      distribution,
      distributionPaths: ["/*"],
    });
  }
}
