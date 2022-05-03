import { Stage, StageProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import { AuthenticationServiceStack } from "./authentication-service-stack";
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { CertificateStack } from "./certificate-stack";
import { HomepageAppStack } from "./homepage-app-stack";
import { PaymentServiceStack } from "./payment-service-stack";
import { PostLoaderServiceStack } from "./post-loader-service-stack";
import { PostSchedulerServiceStack } from "./post-scheduler-service-stack";
import { PostSubmissionServiceStack } from "./post-submission-service-stack";
import { StageConfig } from "./stage-config";
import { UsageTableStack } from "./usage-table-stack";
import { UsageTrackerServiceStack } from "./usage-tracker-service-stack";
import { UserPoolStack } from "./user-stack";
import { WebClientAppStack } from "./web-client-app-stack";

interface ApplicationStageProps extends StageProps {
  stageName: string;
  stageConfig: StageConfig;
}

/**
 * Deployable unit of web service this
 */
export class ApplicationStage extends Stage {
  stage: string;
  domainName: string;

  constructor(scope: Construct, id: string, props: ApplicationStageProps) {
    super(scope, id, props);

    this.stage = props.stageName;

    // const account = config["account"];
    // const region = config["region"];
    const domainName = props.stageConfig.domainName;
    this.domainName = domainName;
    const alarmTopicArn = props.stageConfig.alarmTopicArn;
    const countryWhitelistPerCapita: string[] =
      props.stageConfig.countryWhitelistPerCapita;
    const countryWhitelistForConvenience: string[] =
      props.stageConfig.countryWhitelistForConvenience;
    const countryWhitelist = countryWhitelistPerCapita.concat(
      countryWhitelistForConvenience
    );
    const redditSecretName = "RedditApplication";
    const cursorEncSecretName = "CursorKey";

    const certificateStack = new CertificateStack(this, "Certificates", {
      stage: props.stageName,
      domainName,
      hostedZoneId: props.stageConfig.hostedZoneId,
    });

    const userPoolStack = new UserPoolStack(this, "UserPool", {
      domainName,
      env: props.env,
    });

    new AuthenticationServiceStack(this, "AuthenticationService", {
      stage: props.stageName,
      domainName,
      certificateStack,
      userPoolStack,
    });

    new HomepageAppStack(this, "HomepageApp", {
      stage: props.stageName,
      certificateStack,
      domainName,
      countryWhitelist,
    });

    new WebClientAppStack(this, "WebClientApp", {
      domainName,
      cloudfrontCertificateArn:
        certificateStack.cloudfrontCertificate.certificateArn,
      applicationSubdomain: props.stageConfig.applicationSubdomain,
      hostedZone: certificateStack.hostedZone,
      countryWhitelist,
    });

    const authorizerServiceStack = new AuthorizerServiceStack(
      this,
      "AuthorizerService",
      {
        stage: props.stageName,
        alarmTopicArn,
        userPoolId: userPoolStack.userPool.userPoolId,
        env: props.env,
      }
    );

    const paymentServiceStack = new PaymentServiceStack(
      this,
      "PaymentService",
      {
        stage: props.stageName,
        domainName,
        certificate: certificateStack.localCertificate,
        hostedZone: certificateStack.hostedZone,
      }
    );

    const usageTableStack = new UsageTableStack(this, "UsageTable", {
      stage: props.stageName,
    });

    const postSchedulerServiceStack = new PostSchedulerServiceStack(
      this,
      "PostSchedulerService",
      {
        domainName,
        userPoolArn: userPoolStack.userPool.userPoolArn,
        certificate: certificateStack.localCertificate,
        stage: props.stageName,
        authorizerServiceStack,
        alarmTopicArn,
        hostedZone: certificateStack.hostedZone,
        subscriptionsTable: paymentServiceStack.subscriptionsTable,
        usageTable: usageTableStack.usageTable,
        redditSecretName,
        cursorEncSecretName,
        userPoolId: userPoolStack.userPool.userPoolId,
      }
    );

    const usageTrackerServiceStack = new UsageTrackerServiceStack(
      this,
      "UsageTrackerService",
      {
        stage: props.stageName,
        subscriptionsTable: paymentServiceStack.subscriptionsTable,
        redditAccountsTable: postSchedulerServiceStack.redditAccountsTable,
        usageTable: usageTableStack.usageTable,
        redditPostsTable: postSchedulerServiceStack.table,
      }
    );

    const postSubmissionServiceStack = new PostSubmissionServiceStack(
      this,
      "PostSubmissionService",
      {
        stage: props.stageName,
        redditAccountsTable: postSchedulerServiceStack.redditAccountsTable,
        redditSecretName,
        domainName,
        postTable: postSchedulerServiceStack.table,
      }
    );

    new PostLoaderServiceStack(this, "PostLoaderService", {
      stage: props.stageName,
      postTable: postSchedulerServiceStack.table,
      dateIndexName: postSchedulerServiceStack.dateIndexName,
      postQueue: postSubmissionServiceStack.queue,
      alarmTopicArn,
      subscriptionTable: paymentServiceStack.subscriptionsTable,
      usageTable: usageTableStack.usageTable,
    });
  }
}
