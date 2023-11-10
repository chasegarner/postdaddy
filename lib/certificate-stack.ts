import { Stack, StackProps } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
} from "aws-cdk-lib/aws-certificatemanager";
import { IPublicHostedZone, PublicHostedZone } from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";
import { StageName } from "./types";

interface Props extends StackProps {
  stage: StageName;
  webDomainName: string;
  hostedZoneId: string;
  subdomains: string[];
}

export class CertificateStack extends Stack {
  hostedZone: IPublicHostedZone;
  regionalCertificate: Certificate;

  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);

    this.hostedZone = PublicHostedZone.fromPublicHostedZoneAttributes(
      this,
      "ApplicationDomainHostedZone",
      {
        zoneName: props.webDomainName,
        hostedZoneId: props.hostedZoneId,
      },
    );

    this.regionalCertificate = new Certificate(this, "RegionalCertificate", {
      domainName: props.webDomainName,
      subjectAlternativeNames: props.subdomains.map(
        (subdomain) => `${subdomain}.${props.webDomainName}`,
      ),
      validation: CertificateValidation.fromDns(this.hostedZone),
    });
  }
}
