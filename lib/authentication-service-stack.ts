import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Table } from "aws-cdk-lib/aws-dynamodb";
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
import { CertificateStack } from "./certificate-stack";
import { UserPoolStack } from "./user-stack";

interface AuthenticationServiceStackProps extends StackProps {
  certificateStack: CertificateStack;
  userPoolStack: UserPoolStack;
  stage: string;
  domainName: string;
  emailVerificationTable: Table;
}

export class AuthenticationServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: AuthenticationServiceStackProps
  ) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "AuthenticationLambda", {
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.authenticator_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        CLIENT_ID: props.userPoolStack.clientId,
        CLIENT_SECRET: props.userPoolStack.clientSecret,
        USER_POOL_ID: props.userPoolStack.userPool.userPoolId,
        DOMAIN_NAME: props.domainName,
        EMAIL_VERIFICATION_TABLE_NAME: props.emailVerificationTable.tableName,
      },
      logRetention: RetentionDays.FIVE_DAYS,
      timeout: Duration.seconds(20),
    });

    // TODO: Update for production, setting a retention period
    // lambda.logGroup.applyRemovalPolicy(RemovalPolicy.DESTROY);

    lambda.role?.attachInlinePolicy(
      new Policy(this, "AuthenticationUserPoolPolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:AdminConfirmSignUp",
              "cognito-idp:AdminInitiateAuth",
              "cognito-idp:GetUser",
              "cognito-idp:RevokeToken",
              "cognito-idp:SignUp",
            ],
            resources: [props.userPoolStack.userPool.userPoolArn],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: ["ses:SendEmail"],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    props.emailVerificationTable.grant(lambda, "dynamodb:PutItem");

    const lambdaIntegration = new HttpLambdaIntegration(
      "RPAuthLambdaIntegration",
      lambda
    );

    const domainName = new DomainName(this, "AuthenticationApiDomainName", {
      domainName: `auth.${props.domainName}`,
      certificate: props.certificateStack.localCertificate,
    });

    const debugOrigins =
      props.stage == "dev"
        ? ["http://localhost:8080", "http://localhost:8081"]
        : [];

    const api = new HttpApi(this, "RPAuthenticationHttpApi", {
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
    new ARecord(this, "AuthenticationApiARecord", {
      target: RecordTarget.fromAlias(apiDomainRecordTarget),
      recordName: `auth.${props.domainName}`,
      zone: props.certificateStack.hostedZone,
    });
  }
}
