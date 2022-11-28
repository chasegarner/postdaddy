import { Stack, StackProps } from "aws-cdk-lib";
import {
  Certificate,
  CertificateValidation,
  DnsValidatedCertificate,
} from "aws-cdk-lib/aws-certificatemanager";
import { HostedZone, IHostedZone } from "aws-cdk-lib/aws-route53";
import { EmailIdentity, Identity } from "aws-cdk-lib/aws-ses";
import { Construct } from "constructs";

interface CertificateStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  hostedZoneId: string;
}

export class CertificateStack extends Stack {
  hostedZone: IHostedZone;
  cloudfrontCertificate: Certificate;
  localCertificate: Certificate;
  cognitoCustomDomainCertificate: Certificate;

  constructor(scope: Construct, id: string, props: CertificateStackProps) {
    super(scope, id, props);

    this.hostedZone = HostedZone.fromHostedZoneAttributes(
      this,
      "ApplicationDomainHostedZone",
      {
        zoneName: props.webDomainName,
        hostedZoneId: props.hostedZoneId,
      }
    );

    const registeredSubdomains = [
      `www.${props.webDomainName}`,
      `auth.${props.webDomainName}`,
      `app.${props.webDomainName}`,
      `api.${props.webDomainName}`,
      `support.${props.webDomainName}`,
      `blog.${props.webDomainName}`,
      `status.${props.webDomainName}`,
      `payments.${props.webDomainName}`,
      `hooks.${props.webDomainName}`,
    ];

    this.localCertificate = new Certificate(
      this,
      "AppLocalEndpointCertificate",
      {
        domainName: props.webDomainName,
        subjectAlternativeNames: registeredSubdomains,
        validation: CertificateValidation.fromDns(this.hostedZone),
      }
    );

    if (props.stage === "localstack") {
      this.cloudfrontCertificate = this.localCertificate;
    } else {
      this.cloudfrontCertificate = new DnsValidatedCertificate(
        this,
        "AppCloudfrontEndpointCertificate",
        {
          domainName: props.webDomainName,
          subjectAlternativeNames: registeredSubdomains,
          region: "us-east-1",
          hostedZone: this.hostedZone,
        }
      );
    }

    if (props.stage === "localstack") {
      this.cognitoCustomDomainCertificate = new Certificate(
        this,
        "CognitoCustomDomainCertificate",
        {
          domainName: `federate.${props.webDomainName}`,
          validation: CertificateValidation.fromDns(this.hostedZone),
        }
      );
    } else {
      this.cognitoCustomDomainCertificate = new DnsValidatedCertificate(
        this,
        "CognitoCustomDomainCertificate",
        {
          domainName: `federate.${props.webDomainName}`,
          region: "us-east-1",
          hostedZone: this.hostedZone,
        }
      );
    }

    new EmailIdentity(this, "EmailSenderIdentity", {
      identity: Identity.publicHostedZone(this.hostedZone),
    });
  }
}
