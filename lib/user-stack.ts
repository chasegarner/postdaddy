import { RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import {
  AccountRecovery,
  OAuthScope,
  UserPool,
  UserPoolClientIdentityProvider,
  VerificationEmailStyle,
} from "aws-cdk-lib/aws-cognito";
import {
  AwsCustomResource,
  AwsCustomResourcePolicy,
  PhysicalResourceId,
} from "aws-cdk-lib/custom-resources";
import { Construct } from "constructs";

interface UserResourceStackProps extends StackProps {
  domain: string;
}

export class UserResourceStack extends Stack {
  userPool: UserPool;
  clientId: string;
  clientSecret: string;
  constructor(scope: Construct, id: string, props: UserResourceStackProps) {
    super(scope, id, props);

    const domainPrefix = "of-tools-beta";

    this.userPool = new UserPool(this, "OfToolsUserPool", {
      autoVerify: { email: true },
      deviceTracking: {
        challengeRequiredOnNewDevice: true,
        deviceOnlyRememberedOnUserPrompt: true,
      },
      selfSignUpEnabled: true,
      signInAliases: {
        email: true,
      },
      passwordPolicy: {
        minLength: 14,
        requireDigits: false,
        requireLowercase: false,
        requireSymbols: false,
        requireUppercase: false,
      },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      // email: UserPoolEmail.withSES({
      //   fromEmail: `no-reply@${props.domain}`,
      //   fromName: "OF Tools (beta)",
      //   replyTo: `support@${props.domain}`
      // }),
      userVerification: {
        emailBody:
          "Thanks for signing up! Verify your account via {##Verify Email##}",
        emailStyle: VerificationEmailStyle.LINK,
        emailSubject: "Verify your OF Tools account",
      },
      removalPolicy: RemovalPolicy.DESTROY, // TODO: Change this for production
    });
    const poolClient = this.userPool.addClient("DjangoClient", {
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
          `https://${props.domain}`,
          `https://${props.domain}/accounts/user-pool/login/callback/`,
        ],
        logoutUrls: [`https://${props.domain}`],
      },
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      generateSecret: true,
      supportedIdentityProviders: [UserPoolClientIdentityProvider.COGNITO],
    });
    this.userPool.addDomain("CDomain", {
      cognitoDomain: {
        domainPrefix,
      },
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
  }
}
