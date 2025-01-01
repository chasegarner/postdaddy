import { CorsHttpMethod, HttpApi } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { Duration, RemovalPolicy, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { ITable, Table } from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { ILogGroup, LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ARecord, IHostedZone, RecordTarget } from "aws-cdk-lib/aws-route53";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";
import { UserPoolStack } from "./user-stack";
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  GeoRestriction,
  HttpVersion,
  OriginProtocolPolicy,
  OriginRequestPolicy,
  SecurityPolicyProtocol,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { HttpOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { IQueue } from "aws-cdk-lib/aws-sqs";
import { getEffectiveStageName, StageName } from "./types";
import { IBucket } from "aws-cdk-lib/aws-s3";

interface AuthenticationServiceStackProps extends StackProps {
  certificate: Certificate;
  hostedZone: IHostedZone;
  userPoolStack: UserPoolStack;
  stage: StageName;
  webDomainName: string;
  pendingAuthorizationsTable: Table;
  alarmTopic: ITopic;
  miscAuthTable: Table;
  usersTable: Table;
  appSecretKey: ISecret;
  countryWhitelist: string[];
  originVerifyToken: string;
  authorizerServiceStack: AuthorizerServiceStack;
  webAclId: string | undefined;
  eventTable: ITable;
  eventQueue: IQueue;
  sendEmailQueue: IQueue;
  appConfigBucket: IBucket;
  emailMarketingEnabled: boolean;
}

export class AuthenticationServiceStack extends Stack {
  logGroup: ILogGroup;
  constructor(
    scope: Construct,
    id: string,
    props: AuthenticationServiceStackProps,
  ) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "AuthenticationLambda", {
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["authenticator.app.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        EFFECTIVE_STAGE: getEffectiveStageName(props.stage),
        CLIENT_ID: props.userPoolStack.clientId,
        CLIENT_SECRET: props.userPoolStack.clientSecret,
        USER_POOL_ID: props.userPoolStack.userPool.userPoolId,
        DOMAIN_NAME: props.webDomainName,
        EMAIL_VERIFICATION_TABLE_NAME:
          props.pendingAuthorizationsTable.tableName,
        MISC_AUTH_TABLE_NAME: props.miscAuthTable.tableName,
        APP_SECRET_KEY_NAME: props.appSecretKey.secretName,
        USERS_TABLE_NAME: props.usersTable.tableName,
        EVENT_QUEUE_URL: props.eventQueue.queueUrl,
        EVENT_TABLE_NAME: props.eventTable.tableName,
        SEND_EMAIL_QUEUE_URL: props.sendEmailQueue.queueName,
        APP_CONFIG_BUCKET: props.appConfigBucket.bucketName,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "AuthenticationService",
        EMAIL_MARKETING_ENABLED: props.emailMarketingEnabled ? "true" : "false",
      },
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
      memorySize: 512,
      logFormat: "JSON",
    });
    this.logGroup = new LogGroup(this, "AuthenticationLambdaLogGroup", {
      logGroupName: `/aws/lambda/${lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    const latest = lambda.addAlias("Live");

    if (props.stage === "prod") {
      // const autoScaling = latest.addAutoScaling({
      //   maxCapacity: 5,
      // });
      // autoScaling.scaleOnUtilization({
      //   utilizationTarget: 0.7,
      // });
    }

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
        ],
      }),
    );

    props.appSecretKey.grantRead(lambda);

    props.pendingAuthorizationsTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:DeleteItem",
    );
    props.miscAuthTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:DeleteItem",
    );
    props.usersTable.grant(
      lambda,
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
    );

    props.eventTable.grant(lambda, "dynamodb:PutItem");

    props.eventQueue.grantSendMessages(lambda);
    props.sendEmailQueue.grantSendMessages(lambda);

    props.appConfigBucket.grantRead(lambda);

    const lambdaIntegration = new HttpLambdaIntegration(
      "RPAuthLambdaIntegration",
      props.stage === "prod" ? latest : lambda,
    );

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
          "x-origin-verify",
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
      defaultAuthorizer: props.authorizerServiceStack.makeOriginAuthorizer(
        "AuthenticationServiceOriginAuthorizer",
      ),
    });

    if (props.stage === "localstack") {
      Tags.of(api).add("_custom_id_", "postdaddy-auth");
    }

    const apiEndpointDomain = api.url!.replace("https://", "").replace("/", "");

    const distribution = new Distribution(this, "AuthApiDistribution", {
      defaultBehavior: {
        origin: new HttpOrigin(apiEndpointDomain, {
          protocolPolicy: OriginProtocolPolicy.HTTPS_ONLY,
          customHeaders: {
            "x-origin-verify": props.originVerifyToken,
          },
        }),
        allowedMethods: AllowedMethods.ALLOW_ALL,
        cachePolicy: CachePolicy.CACHING_DISABLED,
        viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      },
      certificate: props.certificate,
      httpVersion: HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2018,
      domainNames: [`auth.${props.webDomainName}`],
      geoRestriction: GeoRestriction.allowlist(...props.countryWhitelist),
      webAclId: props.webAclId,
    });

    // Must also add an A alias record pointing to API endpoint
    new ARecord(this, "AuthenticationApiARecord", {
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
      recordName: `auth.${props.webDomainName}`,
      zone: props.hostedZone,
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm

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

    if (props.stage === "prod") {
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
}
