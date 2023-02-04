import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { ICertificate } from "aws-cdk-lib/aws-certificatemanager";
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
import { CnameRecord, IHostedZone } from "aws-cdk-lib/aws-route53";
import { Queue } from "aws-cdk-lib/aws-sqs";
import {
  AwsCustomResource,
  AwsCustomResourcePolicy,
  PhysicalResourceId,
} from "aws-cdk-lib/custom-resources";
import { Construct } from "constructs";
import path = require("path");

interface UserPoolStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  cognitoCustomDomainCertificate: ICertificate;
  hostedZone: IHostedZone;
  temporaryAuthorizationTable: Table;
  miscAuthTable: Table;
}

export class UserPoolStack extends Stack {
  userPool: UserPool;
  clientId: string;
  clientSecret: string;
  constructor(scope: Construct, id: string, props: UserPoolStackProps) {
    super(scope, id, props);

    const isPublicFacingStage =
      props.stage === "beta" || props.stage === "prod";

    // TODO: This is way too complicated since the actual email address must be verified in SES
    // const userPoolEmail = isPublicFacingStage
    //   ? UserPoolEmail.withSES({
    //       fromEmail: `no-reply@${props.webDomainName}`,
    //       fromName: "PostDaddy",
    //     })
    //   : undefined;
    const userPoolEmail = undefined;

    this.userPool = new UserPool(this, "OfToolsUserPool", {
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
        spoofer: new BooleanAttribute({ mutable: true }),
        uid: new StringAttribute({ mutable: true }),
      },
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
    });

    if (isPublicFacingStage) {
      const userPoolDomain = this.userPool.addDomain("CDomain", {
        customDomain: {
          domainName: `federate.${props.webDomainName}`,
          certificate: props.cognitoCustomDomainCertificate,
        },
      });

      new CnameRecord(this, "CognitoDomainCnameRecord", {
        recordName: "federate",
        domainName: userPoolDomain.cloudFrontDomainName,
        zone: props.hostedZone,
      });
    }

    const supportedIdentityProviders: UserPoolClientIdentityProvider[] = [];

    const facebookClientId = process.env["POSTDADDY_FACEBOOK_APP_ID"];
    const facebookClientSecret = process.env["POSTDADDY_FACEBOOK_APP_SECRET"];

    if (facebookClientId && facebookClientSecret) {
      new UserPoolIdentityProviderFacebook(this, "FacebookPool", {
        userPool: this.userPool,
        clientId: facebookClientId,
        clientSecret: facebookClientSecret,
        scopes: ["email", "public_profile"],
        attributeMapping: {
          email: ProviderAttribute.FACEBOOK_EMAIL,
        },
      });
      supportedIdentityProviders.push(UserPoolClientIdentityProvider.FACEBOOK);
    }

    const googleClientId = process.env["POSTDADDY_GOOGLE_APP_ID"];
    const googleClientSecret = process.env["POSTDADDY_GOOGLE_APP_SECRET"];

    if (googleClientId && googleClientSecret) {
      new UserPoolIdentityProviderGoogle(this, "GooglePool", {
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
      });
      supportedIdentityProviders.push(UserPoolClientIdentityProvider.GOOGLE);
    }

    const poolClient = this.userPool.addClient("RPWebAppPoolClient", {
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
          `https://auth.${props.webDomainName}/v1/complete-social-login-facebook`,
          `https://auth.${props.webDomainName}/v1/complete-social-login-google`,
        ],
        logoutUrls: [`https://${props.webDomainName}`],
      },
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      generateSecret: true,
      supportedIdentityProviders,
    });

    //TODO: IDK if this is a secure thing to do.
    const describeCognitoUserPoolClient = new AwsCustomResource(
      this,
      "DescribeCognitoUserPoolClient",
      {
        resourceType: "Custom::DescribeCognitoUserPoolClient",
        onCreate: {
          region: props.env!.region!,
          service: "CognitoIdentityServiceProvider",
          action: "describeUserPoolClient",
          parameters: {
            UserPoolId: this.userPool.userPoolId,
            ClientId: poolClient.userPoolClientId,
          },
          physicalResourceId: PhysicalResourceId.of(
            poolClient.userPoolClientId
          ),
        },
        // TODO: can we restrict this policy more?
        policy: AwsCustomResourcePolicy.fromSdkCalls({
          resources: AwsCustomResourcePolicy.ANY_RESOURCE,
        }),
      }
    );

    this.clientSecret = describeCognitoUserPoolClient.getResponseField(
      "UserPoolClient.ClientSecret"
    );
    this.clientId = describeCognitoUserPoolClient.getResponseField(
      "UserPoolClient.ClientId"
    );

    // this.clientId = poolClient.userPoolClientId;
    // this.clientSecret = poolClient.userPoolClientSecret.unsafeUnwrap()

    const sqsLinkUserDlq = new Queue(this, "SocialAccountLinkageDLQ", {
      fifo: true,
    });
    const sqsLinkUserQueue = new Queue(this, "SocialAccountLinkageQueue", {
      visibilityTimeout: Duration.seconds(10),
      fifo: true,
      deadLetterQueue: {
        queue: sqsLinkUserDlq,
        maxReceiveCount: 3,
      },
    });

    const preSignUpLambda = new DockerImageFunction(
      this,
      "UserPreSignUpLambda",
      {
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authenticator.pre_signup.handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          DOMAIN_NAME: props.webDomainName,
          LINKAGE_QUEUE_URL: sqsLinkUserQueue.queueUrl,
        },
        timeout: Duration.seconds(20),
        memorySize: 1024,
      }
    );

    sqsLinkUserQueue.grantSendMessages(preSignUpLambda);

    preSignUpLambda.role?.attachInlinePolicy(
      new Policy(this, "UserPreSignUpLambdaPolicy", {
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
      })
    );

    this.userPool.addTrigger(UserPoolOperation.PRE_SIGN_UP, preSignUpLambda);

    const postPreSignUpLambda = new DockerImageFunction(
      this,
      "UserPostPreSignUpLambda",
      {
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authenticator.post_pre_signup.handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          TEMPORARY_AUTHORIZATION_TABLE_NAME:
            props.temporaryAuthorizationTable.tableName,
          CLIENT_ID: this.clientId,
          CLIENT_SECRET: this.clientSecret,
        },
        timeout: Duration.seconds(10),
        memorySize: 1024,
      }
    );

    postPreSignUpLambda.role?.attachInlinePolicy(
      new Policy(this, "UserPostPreSignUpLambdaPolicy", {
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
      })
    );

    props.temporaryAuthorizationTable.grant(
      postPreSignUpLambda,
      "dynamodb:PutItem"
    );

    props.miscAuthTable.grant(
      postPreSignUpLambda,
      "dynamodb:PutItem",
      "dynamodb:GetItem"
    );

    const postAuthenticationLambda = new DockerImageFunction(
      this,
      "PostAuthenticationLambda",
      {
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authenticator.post_authentication.handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
        },
        timeout: Duration.seconds(10),
        memorySize: 1024,
      }
    );

    postAuthenticationLambda.role?.attachInlinePolicy(
      new Policy(this, "PostAuthenticationLambdaPolicy", {
        statements: [
          new PolicyStatement({
            actions: ["cognito-idp:AdminUpdateUserAttributes"],
            resources: [this.userPool.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    this.userPool.addTrigger(
      UserPoolOperation.POST_CONFIRMATION,
      postAuthenticationLambda
    );

    const sqsEventSource = new SqsEventSource(sqsLinkUserQueue, {
      reportBatchItemFailures: true,
      batchSize: 1,
    });
    postPreSignUpLambda.addEventSource(sqsEventSource);

    sqsLinkUserQueue.grantConsumeMessages(postPreSignUpLambda);
  }
}
