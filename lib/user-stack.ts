import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { ICertificate } from "aws-cdk-lib/aws-certificatemanager";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  AccountRecovery,
  BooleanAttribute,
  OAuthScope,
  ProviderAttribute,
  StringAttribute,
  UserPool,
  UserPoolClientIdentityProvider,
  UserPoolIdentityProviderFacebook,
  UserPoolIdentityProviderGoogle,
  UserPoolOperation,
} from "aws-cdk-lib/aws-cognito";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { ILogGroup, LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { CnameRecord, IHostedZone } from "aws-cdk-lib/aws-route53";
import { ITopic } from "aws-cdk-lib/aws-sns";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import path = require("path");

interface UserPoolStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  cognitoCustomDomainCertificate: ICertificate | undefined;
  hostedZone: IHostedZone;
  temporaryAuthorizationTable: Table;
  miscAuthTable: Table;
  alarmTopic: ITopic;
  usersTable: Table;
}

export class UserPoolStack extends Stack {
  userPool: UserPool;
  clientId: string;
  clientSecret: string;
  socialLinkageLambdaLogGroup: ILogGroup;
  constructor(scope: Construct, id: string, props: UserPoolStackProps) {
    super(scope, id, props);

    const userPoolEmail = undefined;

    this.userPool = new UserPool(this, "PostDaddyUserPool", {
      signInCaseSensitive: false,
      selfSignUpEnabled: true,
      autoVerify: {},
      signInAliases: {
        email: true,
      },
      passwordPolicy: {
        minLength: 8,
        requireDigits: false,
        requireLowercase: false,
        requireSymbols: false,
        requireUppercase: false,
      },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      email: userPoolEmail,
      customAttributes: {
        admin: new BooleanAttribute({ mutable: true }),
        spoofer: new BooleanAttribute({ mutable: true }),
        uid: new StringAttribute({ mutable: true }),
      },
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    if (props.cognitoCustomDomainCertificate !== undefined) {
      const userPoolDomain = this.userPool.addDomain("UserPoolFederateDomain", {
        customDomain: {
          domainName: `federate.${props.webDomainName}`,
          certificate: props.cognitoCustomDomainCertificate,
        },
      });

      new CnameRecord(this, "UserPoolFederateDomainCname", {
        recordName: "federate",
        domainName: userPoolDomain.cloudFrontDomainName,
        zone: props.hostedZone,
      });
    }

    const supportedIdentityProviders: UserPoolClientIdentityProvider[] = [];

    const facebookClientId = process.env["POSTDADDY_FACEBOOK_APP_ID"];
    const facebookClientSecret = process.env["POSTDADDY_FACEBOOK_APP_SECRET"];

    let facebookIdentityProvider: UserPoolIdentityProviderFacebook | undefined =
      undefined;
    if (facebookClientId && facebookClientSecret) {
      facebookIdentityProvider = new UserPoolIdentityProviderFacebook(
        this,
        "FacebookIdentityProvider",
        {
          userPool: this.userPool,
          clientId: facebookClientId,
          clientSecret: facebookClientSecret,
          scopes: ["email", "public_profile"],
          attributeMapping: {
            email: ProviderAttribute.FACEBOOK_EMAIL,
          },
        },
      );
      supportedIdentityProviders.push(UserPoolClientIdentityProvider.FACEBOOK);
    }

    const googleClientId = process.env["POSTDADDY_GOOGLE_APP_ID"];
    const googleClientSecret = process.env["POSTDADDY_GOOGLE_APP_SECRET"];

    let googleIdentityProvider: UserPoolIdentityProviderGoogle | undefined =
      undefined;
    if (googleClientId && googleClientSecret) {
      googleIdentityProvider = new UserPoolIdentityProviderGoogle(
        this,
        "GoogleIdentityProvider",
        {
          userPool: this.userPool,
          clientId: googleClientId,
          clientSecret: googleClientSecret,
          scopes: ["email", "profile"],
          attributeMapping: {
            email: ProviderAttribute.GOOGLE_EMAIL,
            custom: {
              email_verified: ProviderAttribute.other("email_verified"),
            },
          },
        },
      );
      supportedIdentityProviders.push(UserPoolClientIdentityProvider.GOOGLE);
    }

    const poolClient = this.userPool.addClient("PostDaddyUserPoolClient", {
      authFlows: {
        adminUserPassword: true,
      },
      oAuth: {
        flows: {
          authorizationCodeGrant: true,
        },
        scopes: [
          OAuthScope.OPENID,
          OAuthScope.COGNITO_ADMIN,
          OAuthScope.EMAIL,
          OAuthScope.PROFILE,
        ],
        callbackUrls: [
          `https://app.${props.webDomainName}`,
          `https://auth.${props.webDomainName}/complete-social-login-facebook`,
          `https://auth.${props.webDomainName}/complete-social-login-google`,
        ],
        logoutUrls: [`https://${props.webDomainName}`],
      },
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      generateSecret: true,
      supportedIdentityProviders,
    });

    if (facebookIdentityProvider !== undefined) {
      poolClient.node.addDependency(facebookIdentityProvider);
    }

    if (googleIdentityProvider !== undefined) {
      poolClient.node.addDependency(googleIdentityProvider);
    }

    this.clientId = poolClient.userPoolClientId;
    this.clientSecret = poolClient.userPoolClientSecret.unsafeUnwrap();

    const sqsLinkUserDlq = new Queue(this, "SocialAccountLinkageDLQ", {
      fifo: true,
    });
    const sqsLinkUserQueue = new Queue(this, "SocialAccountLinkageQueue", {
      visibilityTimeout: Duration.seconds(12),
      fifo: true,
      deadLetterQueue: {
        queue: sqsLinkUserDlq,
        maxReceiveCount: 3,
      },
    });

    const alarmAction = new SnsAction(props.alarmTopic);

    const preSignUpTriggerLambda = new DockerImageFunction(
      this,
      "UserPoolPreSignUpTriggerLambda",
      {
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authenticator.pre_signup.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          DOMAIN_NAME: props.webDomainName,
          LINKAGE_QUEUE_URL: sqsLinkUserQueue.queueUrl,
          USERS_TABLE_NAME: props.usersTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "PreSignUpTrigger",
        },
        timeout: Duration.seconds(20),
        memorySize: 1024,
      },
    );
    new LogGroup(this, "UserPoolPreSignUpTriggerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${preSignUpTriggerLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    sqsLinkUserQueue.grantSendMessages(preSignUpTriggerLambda);

    preSignUpTriggerLambda.role?.attachInlinePolicy(
      new Policy(this, "UserPoolPreSignUpTriggerLambdaPolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "appconfig:GetConfiguration",
              "appconfig:StartConfigurationSession",
              "appconfig:GetLatestConfiguration",
            ],
            resources: ["*"],
            effect: Effect.ALLOW,
          }),
          new PolicyStatement({
            actions: [
              "cognito-idp:AdminLinkProviderForUser",
              "cognito-idp:GetUser",
              "cognito-idp:ListUsers",
            ],
            resources: [this.userPool.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    // There's no error alarm for this lambda because it uses errors as return values.

    new Alarm(this, "PreSignUpTriggerLambdaThrottleAlarm", {
      metric: preSignUpTriggerLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The pre sign-up lambda is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    this.userPool.addTrigger(
      UserPoolOperation.PRE_SIGN_UP,
      preSignUpTriggerLambda,
    );

    const socialLinkageLambda = new DockerImageFunction(
      this,
      "UserPoolSocialLinkageLambda",
      {
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authenticator.social_linkage.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          TEMPORARY_AUTHORIZATION_TABLE_NAME:
            props.temporaryAuthorizationTable.tableName,
          CLIENT_ID: this.clientId,
          CLIENT_SECRET: this.clientSecret,
          MISC_AUTH_TABLE_NAME: props.miscAuthTable.tableName,
          USERS_TABLE_NAME: props.usersTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "SocialAccountLinkageHandler",
        },
        timeout: Duration.seconds(10),
        memorySize: 1024,
      },
    );
    this.socialLinkageLambdaLogGroup = new LogGroup(
      this,
      "UserPoolSocialLinkageLambdaLogGroup",
      {
        logGroupName: `/aws/lambda/${socialLinkageLambda.functionName}`,
        retention: RetentionDays.THREE_MONTHS,
        removalPolicy:
          props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      },
    );

    socialLinkageLambda.role?.attachInlinePolicy(
      new Policy(this, "UserPoolSocialLinkageLambdaPolicy", {
        statements: [
          new PolicyStatement({
            actions: [
              "cognito-idp:AdminConfirmSignUp",
              "cognito-idp:AdminCreateUser",
              "cognito-idp:AdminInitiateAuth",
              "cognito-idp:AdminLinkProviderForUser",
              "cognito-idp:AdminSetUserPassword",
              "cognito-idp:AdminUpdateUserAttributes",
              "cognito-idp:GetUser",
              "cognito-idp:ListUsers",
            ],
            resources: [this.userPool.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    props.temporaryAuthorizationTable.grant(
      socialLinkageLambda,
      "dynamodb:PutItem",
    );

    props.miscAuthTable.grant(
      socialLinkageLambda,
      "dynamodb:PutItem",
      "dynamodb:GetItem",
    );

    props.usersTable.grant(socialLinkageLambda, "dynamodb:PutItem");

    const sqsEventSource = new SqsEventSource(sqsLinkUserQueue, {
      reportBatchItemFailures: true,
      batchSize: 1,
    });
    socialLinkageLambda.addEventSource(sqsEventSource);
    sqsLinkUserQueue.grantConsumeMessages(socialLinkageLambda);

    new Alarm(this, "SocialLinkageLambdaErrorAlarm", {
      metric: socialLinkageLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The social account linkage lambda is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "SocialLinkageLambdaThrottleAlarm", {
      metric: socialLinkageLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The social account linkage lambda is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    const postConfirmationTriggerLambda = new DockerImageFunction(
      this,
      "UserPoolPostConfirmationTriggerLambda",
      {
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authenticator.post_authentication.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          USERS_TABLE_NAME: props.usersTable.tableName,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "PostConfirmationTrigger",
        },
        timeout: Duration.seconds(10),
        memorySize: 1024,
      },
    );
    new LogGroup(this, "UserPoolPostConfirmationTriggerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${postConfirmationTriggerLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    postConfirmationTriggerLambda.role?.attachInlinePolicy(
      new Policy(this, "UserPoolPostConfirmationTriggerLambdaPolicy", {
        statements: [
          new PolicyStatement({
            actions: ["cognito-idp:AdminUpdateUserAttributes"],
            resources: [this.userPool.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      }),
    );

    new Alarm(this, "PostConfirmationTriggerLambdaErrorAlarm", {
      metric: postConfirmationTriggerLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Cognito post-confirmation trigger lambda is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "PostConfirmationTriggerLambdaThrottleAlarm", {
      metric: postConfirmationTriggerLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Cognito post-confirmation trigger lambda is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    this.userPool.addTrigger(
      UserPoolOperation.POST_CONFIRMATION,
      postConfirmationTriggerLambda,
    );
  }
}
