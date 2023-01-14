import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpNoneAuthorizer,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { Stack, StackProps, Tags } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  ARecord,
  IAliasRecordTarget,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";

interface HooksApiStackProps extends StackProps {
  webDomainName: string;
  certificate: Certificate;
  stage: string;
  hostedZone: IHostedZone;
}

export class HooksApiStack extends Stack {
  api: HttpApi;
  constructor(scope: Construct, id: string, props: HooksApiStackProps) {
    super(scope, id, props);

    const domainName = new DomainName(this, "HooksApiDomainName", {
      domainName: `hooks.${props.webDomainName}`,
      certificate: props.certificate,
    });

    const debugOrigins =
      props.stage !== "prod"
        ? [
            "http://postdaddy.internal:8080",
            "http://app.postdaddy.internal:8081",
          ]
        : [];

    this.api = new HttpApi(this, "HooksHttpApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-csrf",
          "x-id",
          "x-as",
          "x-context",
          "x-spoof",
        ],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.PUT,
        ],
        allowOrigins: [`https://app.${props.webDomainName}`, ...debugOrigins],
        allowCredentials: true,
      },
      defaultAuthorizer: new HttpNoneAuthorizer(),
      defaultDomainMapping:
        props.stage === "localstack"
          ? undefined
          : {
              domainName,
              mappingKey: "v1",
            },
    });

    if (props.stage === "localstack") {
      Tags.of(this.api).add("_custom_id_", "hooks");
    }

    const apiDomainRecordTarget: IAliasRecordTarget = {
      bind: (one, two) => {
        return {
          hostedZoneId: domainName.regionalHostedZoneId,
          dnsName: domainName.regionalDomainName,
        };
      },
    };

    if (props.stage !== "localstack") {
      // Must also add an A alias record pointing to API endpoint
      new ARecord(this, "HooksApiARecord", {
        target: RecordTarget.fromAlias(apiDomainRecordTarget),
        recordName: `hooks.${props.webDomainName}`,
        zone: props.hostedZone,
      });
    }
  }
}
