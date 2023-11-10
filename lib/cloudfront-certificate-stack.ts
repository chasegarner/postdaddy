import { Stack, StackProps } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
} from "aws-cdk-lib/aws-certificatemanager";
import { IHostedZone } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
  webDomainName: string;
  hostedZone: IHostedZone;
  regionalCertificate: Certificate;
  subdomains: string[];
  defaultRegion: string;
}

export class CloudfrontCertificateStack extends Stack {
  cloudfrontCertificate: Certificate;
  cognitoCustomDomainCertificate: Certificate;

  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    if (props.defaultRegion === props.env?.region) {
      this.cloudfrontCertificate = props.regionalCertificate;
    } else {
      this.cloudfrontCertificate = new Certificate(
        this,
        "CloudfrontCertificate",
        {
          domainName: props.webDomainName,
          subjectAlternativeNames: props.subdomains.map(
            (subdomain) => `${subdomain}.${props.webDomainName}`,
          ),
          validation: CertificateValidation.fromDns(props.hostedZone),
        },
      );
    }
  }
}
