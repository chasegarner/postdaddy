import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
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
import { AuthorizerServiceStack } from "./authorizer-service-stack";

interface BaseApiStackProps extends StackProps {
  webDomainName: string;
  certificate: Certificate;
  stage: string;
  authorizerServiceStack: AuthorizerServiceStack;
  hostedZone: IHostedZone;
}

export class BaseApiStack extends Stack {
  api: HttpApi;
  constructor(scope: Construct, id: string, props: BaseApiStackProps) {
    super(scope, id, props);

    const domainName = new DomainName(this, "ApiDomainName", {
      domainName: `api.${props.webDomainName}`,
      certificate: props.certificate,
    });

    const debugOrigins =
      props.stage !== "prod"
        ? [
            "http://postdaddy.internal:8080",
            "http://app.postdaddy.internal:8081",
          ]
        : [];

    this.api = new HttpApi(this, "RedditPostSchedulerHttpApi", {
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
      defaultAuthorizer: props.authorizerServiceStack.makeAuthorizer("main"),
      defaultDomainMapping:
        props.stage === "localstack"
          ? undefined
          : {
              domainName,
              mappingKey: "v1",
            },
    });

    if (props.stage === "localstack") {
      Tags.of(this.api).add("_custom_id_", "postdaddy");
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
      new ARecord(this, "ApiARecord", {
        target: RecordTarget.fromAlias(apiDomainRecordTarget),
        recordName: `api.${props.webDomainName}`,
        zone: props.hostedZone,
      });
    }
  }
}
