import {
  CorsHttpMethod,
  DomainName,
  HttpApi,
} from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, RemovalPolicy, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import {
  ARecord,
  IAliasRecordTarget,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";
import { UserPoolStack } from "./user-stack";

interface AuthenticationServiceStackProps extends StackProps {
  regionalCertificate: Certificate;
  hostedZone: IHostedZone;
  userPoolStack: UserPoolStack;
  stage: string;
  webDomainName: string;
  pendingAuthorizationsTable: Table;
  highPriorityAlertTopic: ITopic;
  miscAuthTable: Table;
  usersTable: Table;
  appSecretKey: ISecret;
}

export class AuthenticationServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: AuthenticationServiceStackProps
  ) {
    super(scope, id, props);

    const signupAlertSnsTopic = new Topic(this, "SignupAlertTopic", {
      displayName: "UserSignupAlertTopic",
    });

    const lambda = new DockerImageFunction(this, "AuthenticationLambda", {
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["authenticator.app.handler"],
        }
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        CLIENT_ID: props.userPoolStack.clientId,
        CLIENT_SECRET: props.userPoolStack.clientSecret,
        USER_POOL_ID: props.userPoolStack.userPool.userPoolId,
        DOMAIN_NAME: props.webDomainName,
        EMAIL_VERIFICATION_TABLE_NAME:
          props.pendingAuthorizationsTable.tableName,
        SIGNUP_TOPIC_ARN: signupAlertSnsTopic.topicArn,
        MISC_AUTH_TABLE_NAME: props.miscAuthTable.tableName,
        APP_SECRET_KEY_NAME: props.appSecretKey.secretName,
        USERS_TABLE_NAME: props.usersTable.tableName,
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
      memorySize: 1024,
    });
    new LogGroup(this, "AuthenticationLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    lambda.role?.attachInlinePolicy(
      new Policy(this, "AuthenticationUserPoolPolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:AdminConfirmSignUp",
              "cognito-idp:AdminInitiateAuth",
              "cognito-idp:AdminUpdateUserAttributes",
              "cognito-idp:GetUser",
              "cognito-idp:RevokeToken",
              "cognito-idp:SignUp",
              "cognito-idp:AdminDeleteUser",
              "cognito-idp:AdminSetUserPassword",
              "cognito-idp:AdminGetUser",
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

    props.appSecretKey.grantRead(lambda);

    props.pendingAuthorizationsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:DeleteItem"
    );
    props.miscAuthTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:DeleteItem"
    );
    props.usersTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem"
    );

    const lambdaIntegration = new HttpLambdaIntegration(
      "RPAuthLambdaIntegration",
      lambda
    );

    const domainName = new DomainName(this, "AuthenticationApiDomainName", {
      domainName: `auth.${props.webDomainName}`,
      certificate: props.regionalCertificate,
    });

    const debugOrigins =
      props.stage !== "prod"
        ? [
            "http://postdaddy.internal:8080",
            "http://app.postdaddy.internal:8081",
          ]
        : [];

    const api = new HttpApi(this, "RPAuthenticationHttpApi", {
      corsPreflight: {
        allowHeaders: [
          "Authorization",
          "Content-Type",
          "x-auth",
          "x-refresh",
          "x-csrf",
        ],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.DELETE,
          CorsHttpMethod.OPTIONS,
        ],
        allowOrigins: [
          `https://${props.webDomainName}`,
          `https://app.${props.webDomainName}`,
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

    if (props.stage === "localstack") {
      Tags.of(api).add("_custom_id_", "postdaddy-auth");
    }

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
      recordName: `auth.${props.webDomainName}`,
      zone: props.hostedZone,
    });

    signupAlertSnsTopic.grantPublish(lambda);

    const alarmAction = new SnsAction(props.highPriorityAlertTopic);

    // TODO: Add a high latency alarm

    new Alarm(this, "AuthenticationErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Authenticator failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "AuthenticationThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Authenticator is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
