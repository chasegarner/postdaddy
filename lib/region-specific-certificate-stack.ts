import { Stack, StackProps } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
} from "aws-cdk-lib/aws-certificatemanager";
import { IHostedZone } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";

interface Props extends StackProps {
  stage: string;
  webDomainName: string;
  hostedZone: IHostedZone;
  localCertificate: Certificate;
  subdomains: string[];
  defaultRegion: string;
}

export class RegionSpecificCertificatesStack extends Stack {
  cloudfrontCertificate: Certificate;
  cognitoCustomDomainCertificate: Certificate;

  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    if (props.defaultRegion === props.env?.region) {
      this.cloudfrontCertificate = props.localCertificate;
    } else {
      this.cloudfrontCertificate = new Certificate(
        this,
        "AppCloudfrontEndpointCertificate",
        {
          domainName: props.webDomainName,
          subjectAlternativeNames: props.subdomains.map(
            (subdomain) => `${subdomain}.${props.webDomainName}`
          ),
          validation: CertificateValidation.fromDns(props.hostedZone),
        }
      );
    }

    this.cognitoCustomDomainCertificate = new Certificate(
      this,
      "CognitoCustomDomainCertificate",
      {
        domainName: `federate.${props.webDomainName}`,
        validation: CertificateValidation.fromDns(props.hostedZone),
      }
    );
  }
}
