import { Stack, StackProps } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
} from "aws-cdk-lib/aws-certificatemanager";
import { HostedZone, IHostedZone } from "aws-cdk-lib/aws-route53";
import { EmailIdentity, Identity } from "aws-cdk-lib/aws-ses";
import { Construct } from "constructs";

interface Props extends StackProps {
  stage: string;
  webDomainName: string;
  hostedZoneId: string;
  subdomains: string[];
}

export class CertificateStack extends Stack {
  hostedZone: IHostedZone;
  localCertificate: Certificate;

  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    this.hostedZone = HostedZone.fromHostedZoneAttributes(
      this,
      "ApplicationDomainHostedZone",
      {
        zoneName: props.webDomainName,
        hostedZoneId: props.hostedZoneId,
      }
    );

    this.localCertificate = new Certificate(
      this,
      "AppLocalEndpointCertificate",
      {
        domainName: props.webDomainName,
        subjectAlternativeNames: props.subdomains.map(
          (subdomain) => `${subdomain}.${props.webDomainName}`
        ),
        validation: CertificateValidation.fromDns(this.hostedZone),
      }
    );

    new EmailIdentity(this, "EmailSenderIdentity", {
      identity: Identity.publicHostedZone(this.hostedZone),
    });
  }
}
