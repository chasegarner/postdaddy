import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Certificate, ICertificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  Distribution,
  GeoRestriction,
  HttpVersion,
  OriginProtocolPolicy,
  OriginRequestPolicy,
  SecurityPolicyProtocol,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { HttpOrigin, S3Origin } from "aws-cdk-lib/aws-cloudfront-origins";
import {
  ARecord,
  CnameRecord,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import {
  BlockPublicAccess,
  Bucket,
  BucketAccessControl,
  RedirectProtocol,
} from "aws-cdk-lib/aws-s3";
import {
  BucketDeployment,
  ISource,
  Source,
} from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";
import { StageName } from "./types";

interface HomepageAppStackProps extends StackProps {
  stage: StageName;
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
      accessControl: BucketAccessControl.BUCKET_OWNER_FULL_CONTROL,
      blockPublicAccess: BlockPublicAccess.BLOCK_ACLS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const distribution = new Distribution(this, "PdHomepageCloudfront", {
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

    let sources: ISource[];

    if (props.stage === "prod") {
      sources = [Source.asset("home/dist")];
    } else {
      sources = [Source.asset("home/dist-beta")];
    }

    sources.push(
      Source.data(
        "robots.txt",
        props.stage === "prod"
          ? "User-agent: *\nDisallow:\n"
          : "User-agent: *\nDisallow: /\n",
      ),
    );

    new BucketDeployment(this, "HomepageSiteDeployment", {
      sources: sources,
      destinationBucket: deploymentBucket,
      distribution,
      distributionPaths: ["/*"],
    });

    createWwwRedirect(
      this,
      props.webDomainName,
      props.cloudfrontCertificate,
      props.hostedZone,
      props.countryWhitelist,
    );
  }
}

function createWwwRedirect(
  construct: Construct,
  baseDomainName: string,
  certificate: ICertificate,
  hostedZone: IHostedZone,
  countryWhitelist: string[],
) {
  const wwwRedirectBucket = new Bucket(construct, "HomepageWwwRedirectBucket", {
    bucketName: `www.${baseDomainName}`,
    publicReadAccess: true,
    removalPolicy: RemovalPolicy.DESTROY,
    accessControl: BucketAccessControl.BUCKET_OWNER_FULL_CONTROL,
    blockPublicAccess: BlockPublicAccess.BLOCK_ACLS,
    websiteRedirect: {
      hostName: baseDomainName,
      protocol: RedirectProtocol.HTTPS,
    },
  });

  const distribution = new Distribution(
    construct,
    "HomepageWwwRedirectDistribution",
    {
      defaultBehavior: {
        origin: new HttpOrigin(wwwRedirectBucket.bucketWebsiteDomainName, {
          protocolPolicy: OriginProtocolPolicy.HTTP_ONLY,
        }),
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER,
      },
      httpVersion: HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2018,
      certificate: certificate,
      domainNames: [`www.${baseDomainName}`],
      geoRestriction: GeoRestriction.allowlist(...countryWhitelist),
    },
  );

  new CnameRecord(construct, "HomepageWwwRedirectCnameRecord", {
    zone: hostedZone,
    recordName: "www",
    domainName: distribution.distributionDomainName,
  });
}
