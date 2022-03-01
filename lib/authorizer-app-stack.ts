import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import {
  ARecord,
  IAliasRecordTarget,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";
import * as path from "path";
import { FixedResourceStack } from "./fixed-resource-stack";
import { UserResourceStack } from "./user-stack";

interface AuthorizerAppStackProps extends StackProps {
  fixedResourceStack: FixedResourceStack;
  userResourceStack: UserResourceStack;
  stage: string;
  domainName: string;
}

export class AuthorizerAppStack extends Stack {
  constructor(scope: Construct, id: string, props: AuthorizerAppStackProps) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "RPAuthLambda", {
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "authorizer"),
        {
          cmd: ["app.authorizer_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        CLIENT_ID: props.userResourceStack.clientId,
        CLIENT_SECRET: props.userResourceStack.clientSecret,
        USER_POOL_ID: props.userResourceStack.userPool.userPoolId,
        DOMAIN_NAME: props.domainName,
      },
      logRetention: RetentionDays.FIVE_DAYS,
      timeout: Duration.seconds(10),
    });

    // TODO: Update for production, setting a retention period
    // lambda.logGroup.applyRemovalPolicy(RemovalPolicy.DESTROY);

    lambda.role?.attachInlinePolicy(
      new Policy(this, "AuthUserPoolPolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:AdminConfirmSignUp",
              "cognito-idp:AdminInitiateAuth",
              "cognito-idp:GetUser",
              "cognito-idp:RevokeToken",
              "cognito-idp:SignUp",
            ],
            resources: [props.userResourceStack.userPool.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    const lambdaIntegration = new HttpLambdaIntegration(
      "RPAuthLambdaIntegration",
      lambda
    );

    // MANUAL STEP: Recreating the certificate for the website in the web setup stack will change
    // the ARN here. It must be updated in the build config file if changed. It may be better
    // to pull the ARN programatically long-term.
    const domainName = new DomainName(this, "AuthApiDomainName", {
      domainName: `auth.${props.domainName}`,
      certificate: props.fixedResourceStack.localCertificate,
    });

    const debugOrigins =
      props.stage === "beta"
        ? ["http://localhost:8080", "http://localhost:8081"]
        : [];

    const api = new HttpApi(this, "RPAuthHttpApi", {
      corsPreflight: {
        allowHeaders: ["Authorization", "Content-Type", "x-auth", "x-refresh"],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.OPTIONS,
        ],
        allowOrigins: [
          `https://${props.domainName}`,
          `https://app.${props.domainName}`,
          ...debugOrigins,
        ],
        allowCredentials: true,
      },
      defaultIntegration: lambdaIntegration,
      defaultDomainMapping: {
        domainName,
        mappingKey: "v1",
      },
    });

    const apiDomainRecordTarget: IAliasRecordTarget = {
      bind: (one, two) => {
        return {
          hostedZoneId: domainName.regionalHostedZoneId,
          dnsName: domainName.regionalDomainName,
        };
      },
    };

    // Must also add an A alias record pointing to API endpoint
    new ARecord(this, "AuthApiARecord", {
      target: RecordTarget.fromAlias(apiDomainRecordTarget),
      recordName: `auth.${props.domainName}`,
      zone: props.fixedResourceStack.hostedZone,
    });
  }
}
