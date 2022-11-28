import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { ICertificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  AccountRecovery,
  BooleanAttribute,
  OAuthScope,
  ProviderAttribute,
  UserPool,
  UserPoolClientIdentityProvider,
  UserPoolEmail,
  UserPoolIdentityProviderFacebook,
  UserPoolIdentityProviderGoogle,
} from "aws-cdk-lib/aws-cognito";
import { CnameRecord, IHostedZone } from "aws-cdk-lib/aws-route53";
import {
  AwsCustomResource,
  AwsCustomResourcePolicy,
  PhysicalResourceId,
} from "aws-cdk-lib/custom-resources";
import { Construct } from "constructs";

interface UserPoolStackProps extends StackProps {
  stage: string;
  webDomainName: string;
  cognitoCustomDomainCertificate: ICertificate;
  hostedZone: IHostedZone;
}

export class UserPoolStack extends Stack {
  userPool: UserPool;
  clientId: string;
  clientSecret: string;
  constructor(scope: Construct, id: string, props: UserPoolStackProps) {
    super(scope, id, props);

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
      email: UserPoolEmail.withSES({
        fromEmail: `no-reply@${props.webDomainName}`,
        fromName: "PostDaddy",
      }),
      customAttributes: {
        spoofer: new BooleanAttribute({ mutable: true }),
      },
      removalPolicy:
        props.stage !== "prod" ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
    });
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
          OAuthScope.PHONE,
          OAuthScope.PROFILE,
        ],
        callbackUrls: [
          `https://${props.webDomainName}`,
          `https://${props.webDomainName}/accounts/user-pool/login/callback/`,
        ],
        logoutUrls: [`https://${props.webDomainName}`],
      },
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      generateSecret: true,
      supportedIdentityProviders: [UserPoolClientIdentityProvider.COGNITO],
    });

    // TODO: IDK if this is a secure thing to do.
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
    }

    const googleClientId = process.env["POSTDADDY_GOOGLE_APP_ID"];
    const googleClientSecret = process.env["POSTDADDY_GOOGLE_APP_SECRET"];

    if (googleClientId && googleClientSecret) {
      new UserPoolIdentityProviderGoogle(this, "GooglePool", {
        userPool: this.userPool,
        clientId: googleClientId,
        clientSecret: googleClientSecret,
        scopes: [
          "https://www.googleapis.com/auth/userinfo.email",
          "https://www.googleapis.com/auth/userinfo.profile",
        ],
        attributeMapping: {
          email: ProviderAttribute.GOOGLE_EMAIL,
          custom: {
            email_verified: ProviderAttribute.other("email_verified"),
          },
        },
      });
    }
  }
}
