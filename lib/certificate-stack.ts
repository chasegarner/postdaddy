import { Stack, StackProps } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
  DnsValidatedCertificate,
} from "aws-cdk-lib/aws-certificatemanager";
import { HostedZone, IHostedZone } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";

interface CertificateStackProps extends StackProps {
  stage: string;
  domainName: string;
}

export class CertificateStack extends Stack {
  hostedZone: IHostedZone;
  cloudfrontCertificate: Certificate;
  localCertificate: Certificate;

  constructor(scope: Construct, id: string, props: CertificateStackProps) {
    super(scope, id, props);

    // MANUAL STEP: Whenever you create/re-create this resource, you'll have to set the nameservers for the domainName
    // to whatever is generated here.
    this.hostedZone = HostedZone.fromHostedZoneAttributes(
      this,
      "ApplicationDomainHostedZone",
      {
        zoneName: props.domainName,
        hostedZoneId: "Z00163741B96S9ZJMSJN1",
      }
    );

    const registeredSubdomains = [
      `www.${props.domainName}`,
      `auth.${props.domainName}`,
      `app.${props.domainName}`,
      `api.${props.domainName}`,
      `support.${props.domainName}`,
      `blog.${props.domainName}`,
      `status.${props.domainName}`,
      `payments.${props.domainName}`,
      `hooks.${props.domainName}`,
    ];

    this.cloudfrontCertificate = new DnsValidatedCertificate(
      this,
      "AppCloudfrontEndpointCertificate",
      {
        domainName: props.domainName,
        subjectAlternativeNames: registeredSubdomains,
        region: "us-east-1",
        hostedZone: this.hostedZone,
      }
    );

    this.localCertificate = new Certificate(
      this,
      "AppLocalEndpointCertificate",
      {
        domainName: props.domainName,
        subjectAlternativeNames: registeredSubdomains,
        validation: CertificateValidation.fromDns(this.hostedZone),
      }
    );
  }
}
