import { Stack, StackProps } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
  DnsValidatedCertificate,
} from "aws-cdk-lib/aws-certificatemanager";
import { HostedZone } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";

interface FixedResourceStackProps extends StackProps {
  stage: string;
  domain: string;
}

export class FixedResourceStack extends Stack {
  hostedZone: HostedZone;
  endpointCertificate: Certificate;
  localCertificate: Certificate;

  constructor(scope: Construct, id: string, props: FixedResourceStackProps) {
    super(scope, id, props);

    // MANUAL STEP: Whenever you create/re-create this resource, you'll have to set the nameservers for the domain
    // to whatever is generated here.
    this.hostedZone = new HostedZone(this, "OfToolsHostedZone", {
      zoneName: props.domain,
    });

    this.endpointCertificate = new DnsValidatedCertificate(
      this,
      "OfToolsEndpointCertificate",
      {
        domainName: props.domain,
        subjectAlternativeNames: [
          `www.${props.domain}`,
          `auth.${props.domain}`,
          `app.${props.domain}`,
          `api.${props.domain}`,
          `support.${props.domain}`,
          `blog.${props.domain}`,
          `status.${props.domain}`,
        ],
        region: "us-east-1",
        hostedZone: this.hostedZone,
      }
    );

    this.localCertificate = new Certificate(
      this,
      "OfToolsEndpointCertificateLocal",
      {
        domainName: props.domain,
        subjectAlternativeNames: [
          `www.${props.domain}`,
          `auth.${props.domain}`,
          `app.${props.domain}`,
          `api.${props.domain}`,
          `support.${props.domain}`,
          `blog.${props.domain}`,
          `status.${props.domain}`,
        ],
        validation: CertificateValidation.fromDns(this.hostedZone),
      }
    );
  }
}
