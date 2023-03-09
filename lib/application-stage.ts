import { Stage, StageProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import { ApplicationConfigStack } from "./application-config-stack";
import { AuthenticationServiceStack } from "./authentication-service-stack";
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { BaseApiStack } from "./base-api-stack";
import { CertificateStack } from "./certificate-stack";
import { ConfigurationPipelineStack } from "./configuration-pipeline";
import { EventLoaderServiceStack } from "./event-loader-service-stack";
import { EventRunnerServiceStack } from "./event-runner-service-stack";
import { FeedbackServiceStack } from "./feedback-service-stack";
import { HomepageAppStack } from "./homepage-app-stack";
import { HooksApiStack } from "./hooks-api-stack";
import { IndexingServiceStack } from "./indexing-service-stack";
import { PaymentServiceStack } from "./payment-service-stack";
import { PostLoaderServiceStack } from "./post-loader-service-stack";
import { PostSchedulerServiceStack } from "./post-scheduler-service-stack";
import { PostSubmissionServiceStack } from "./post-submission-service-stack";
import { RumMonitorStack } from "./rum-monitor-stack";
import { StageConfig } from "./stage-config";
import { TableStack } from "./table-stack";
import { TableWatcherServiceStack } from "./table-watcher-service";
import { UcHookServiceStack } from "./uc-hook-service";
import { UsageTrackerServiceStack } from "./usage-tracker-service-stack";
import { UserPoolStack } from "./user-stack";
import { WebClientAppStack } from "./web-client-app-stack";

interface ApplicationStageProps extends StageProps {
  stage: string;
  stageConfig: StageConfig;
  publishWebsites: boolean;
}

/**
 * Deployable unit of web service this
 */
export class ApplicationStage extends Stage {
  stage: string;
  webDomainName: string;
  baseApiEndpoint: string;

  constructor(scope: Construct, id: string, props: ApplicationStageProps) {
    super(scope, id, props);

    this.stage = props.stage;

    const webDomainName = props.stageConfig.webDomainName;
    this.webDomainName = webDomainName;
    const baseApiEndpoint = props.stageConfig.baseApiEndpoint;
    const authApiEndpoint = props.stageConfig.authApiEndpoint;
    const paymentApiEndpoint = props.stageConfig.paymentApiEndpoint;
    const alarmTopicArn = props.stageConfig.alarmTopicArn;
    const countryWhitelistPerCapita: string[] =
      props.stageConfig.countryWhitelistPerCapita;
    const countryWhitelistForConvenience: string[] =
      props.stageConfig.countryWhitelistForConvenience;
    const countryWhitelist = countryWhitelistPerCapita.concat(
      countryWhitelistForConvenience
    );
    const redditSecretName = "RedditApplication";
    const imgurClientId = "4682dce69de7062";

    const stripePublishableKey = props.stageConfig.stripePublishableKey;

    const certificateStack = new CertificateStack(this, "Certificates", {
      stage: props.stage,
      webDomainName,
      hostedZoneId: props.stageConfig.hostedZoneId,
    });

    const tableStack = new TableStack(this, "Tables", {
      stage: props.stage,
      env: props.env,
      alarmTopicArn,
    });

    const userPoolStack = new UserPoolStack(this, "UserPool", {
      webDomainName,
      env: props.env,
      stage: props.stage,
      cognitoCustomDomainCertificate:
        certificateStack.cognitoCustomDomainCertificate,
      hostedZone: certificateStack.hostedZone,
      temporaryAuthorizationTable: tableStack.pendingAuthorizationsTable,
      miscAuthTable: tableStack.miscAuthTable,
    });

    new AuthenticationServiceStack(this, "AuthenticationService", {
      stage: props.stage,
      webDomainName,
      certificateStack,
      userPoolStack,
      pendingAuthorizationsTable: tableStack.pendingAuthorizationsTable,
      alarmTopic: tableStack.alarmTopic,
      miscAuthTable: tableStack.miscAuthTable,
      appSecretKey: tableStack.encKeySecret,
    });

    if (props.publishWebsites) {
      new HomepageAppStack(this, "HomepageApp", {
        stage: props.stage,
        certificateStack,
        webDomainName,
        baseApiEndpoint,
        countryWhitelist,
        authApiEndpoint,
        paymentApiEndpoint,
      });

      new WebClientAppStack(this, "WebClientApp", {
        webDomainName,
        baseApiEndpoint,
        cloudfrontCertificateArn:
          certificateStack.cloudfrontCertificate.certificateArn,
        applicationSubdomain: props.stageConfig.applicationSubdomain,
        hostedZone: certificateStack.hostedZone,
        countryWhitelist,
        authApiEndpoint,
        paymentApiEndpoint,
        stripePublishableKey,
        rum: props.stageConfig.rum,
      });
    }

    new RumMonitorStack(this, "RumMonitorStack", {
      webDomainName,
    });

    const authorizerServiceStack = new AuthorizerServiceStack(
      this,
      "AuthorizerService",
      {
        stage: props.stage,
        alarmTopic: tableStack.alarmTopic,
        userPoolId: userPoolStack.userPool.userPoolId,
        env: props.env,
        appSecretKey: tableStack.encKeySecret,
      }
    );

    new PaymentServiceStack(this, "PaymentService", {
      stage: props.stage,
      webDomainName,
      certificate: certificateStack.localCertificate,
      hostedZone: certificateStack.hostedZone,
      subscriptionsTable: tableStack.subscriptionsTable,
      userPoolId: userPoolStack.userPool.userPoolId,
      stripeSecret: tableStack.stripeSecret,
    });

    new EventRunnerServiceStack(this, "EventRunnerService", {
      eventQueue: tableStack.eventQueue,
      eventDql: tableStack.eventDlq,
      stage: props.stage,
      redditAccountsTable: tableStack.redditAccountsTable,
      redditSecretName,
      autoResponderTable: tableStack.autoResponderTable,
      webDomainName,
      baseApiEndpoint,
      standardTopic: tableStack.standardAlertSnsTopic,
      alarmTopic: tableStack.alarmTopic,
      postTable: tableStack.postTable,
      teamTable: tableStack.teamTable,
      userPoolArn: userPoolStack.userPool.userPoolArn,
      userPoolId: userPoolStack.userPool.userPoolId,
      eventTable: tableStack.scheduledEventsTable,
      importRedditPostTable: tableStack.importRedditPostTable,
      ucSecret: tableStack.ucSecret,
      contentFilesystemTable: tableStack.contentFilesystemTable,
      subredditManagerTable: tableStack.subredditManagementTable,
    });

    new EventLoaderServiceStack(this, "EventLoaderService", {
      stage: props.stage,
      eventTable: tableStack.scheduledEventsTable,
      eventTableFireIndexName: tableStack.fireDateIndexName,
      eventQueue: tableStack.eventQueue,
      alarmTopic: tableStack.alarmTopic,
    });

    const baseApiStack = new BaseApiStack(this, "BaseApiStack", {
      webDomainName,
      certificate: certificateStack.localCertificate,
      stage: props.stage,
      authorizerServiceStack,
      hostedZone: certificateStack.hostedZone,
    });

    new PostSchedulerServiceStack(this, "ApiService", {
      api: baseApiStack.api,
      webDomainName,
      baseApiEndpoint,
      userPoolArn: userPoolStack.userPool.userPoolArn,
      stage: props.stage,
      alarmTopic: tableStack.alarmTopic,
      subscriptionsTable: tableStack.subscriptionsTable,
      usageTable: tableStack.usageTable,
      redditSecretName,
      cursorEncSecret: tableStack.encKeySecret,
      userPoolId: userPoolStack.userPool.userPoolId,
      pendingAuthorizationsTable: tableStack.pendingAuthorizationsTable,
      postTable: tableStack.postTable,
      redditAccountsTable: tableStack.redditAccountsTable,
      settingsTable: tableStack.settingsTable,
      importRedditPostTable: tableStack.importRedditPostTable,
      eventQueue: tableStack.eventQueue,
      teamTable: tableStack.teamTable,
      eventTable: tableStack.scheduledEventsTable,
      indexingQueue: tableStack.indexingQueue,
      indexTable: tableStack.indexTable,
      subredditManagementTable: tableStack.subredditManagementTable,
      contentFilesystemTable: tableStack.contentFilesystemTable,
      ucSecret: tableStack.ucSecret,
      imgurClientId,
    });

    new FeedbackServiceStack(this, "FeedbackService", {
      api: baseApiStack.api,
      userPoolArn: userPoolStack.userPool.userPoolArn,
      stage: props.stage,
      alarmTopic: tableStack.alarmTopic,
      userPoolId: userPoolStack.userPool.userPoolId,
    });

    new UsageTrackerServiceStack(this, "UsageTrackerService", {
      stage: props.stage,
      subscriptionsTable: tableStack.subscriptionsTable,
      redditAccountsTable: tableStack.redditAccountsTable,
      usageTable: tableStack.usageTable,
      redditPostsTable: tableStack.postTable,
      alarmTopic: tableStack.alarmTopic,
      contentFilesystemTable: tableStack.contentFilesystemTable,
    });

    const postSubmissionServiceStack = new PostSubmissionServiceStack(
      this,
      "PostSubmissionService",
      {
        stage: props.stage,
        redditAccountsTable: tableStack.redditAccountsTable,
        redditSecretName,
        baseApiEndpoint,
        postTable: tableStack.postTable,
        alarmTopic: tableStack.alarmTopic,
        contentFilesystemTable: tableStack.contentFilesystemTable,
        imgurClientId,
      }
    );

    new PostLoaderServiceStack(this, "PostLoaderService", {
      stage: props.stage,
      postTable: tableStack.postTable,
      fireDateIndexName: tableStack.fireDateIndexName,
      postQueue: postSubmissionServiceStack.queue,
      alarmTopic: tableStack.alarmTopic,
      subscriptionTable: tableStack.subscriptionsTable,
      usageTable: tableStack.usageTable,
    });

    const pipelineName = "PostDaddyConfiguration";
    const appConfig = new ApplicationConfigStack(
      this,
      "ApplicationConfigStack",
      {
        stripeSecret: tableStack.stripeSecret,
        pipelineName,
        subscriptionTable: tableStack.subscriptionsTable,
      }
    );
    new ConfigurationPipelineStack(this, "ConfigPipeline", {
      stage: props.stage,
      appConfigStack: appConfig,
      codestarRoleArn: props.stageConfig.codestarRoleArn,
      pipelineName,
    });

    new IndexingServiceStack(this, "IndexingService", {
      stage: props.stage,
      domainName: webDomainName,
      certificate: certificateStack.localCertificate,
      hostedZone: certificateStack.hostedZone,
      authorizerServiceStack,
      userPoolId: userPoolStack.userPool.userPoolId,
      mainApi: baseApiStack.api,
      indexBotSecret: tableStack.indexBotSecret,
      sfwIndexBotSecret: tableStack.sfwIndexBotSecret,
      indexingQueue: tableStack.indexingQueue,
      indexTable: tableStack.indexTable,
      settingsTable: tableStack.settingsTable,
    });

    const hooksApiStack = new HooksApiStack(this, "HooksApiStack", {
      webDomainName,
      certificate: certificateStack.localCertificate,
      stage: props.stage,
      hostedZone: certificateStack.hostedZone,
    });

    new UcHookServiceStack(this, "UploadcareHookService", {
      stage: props.stage,
      userPoolArn: userPoolStack.userPool.userPoolArn,
      userPoolId: userPoolStack.userPool.userPoolId,
      alarmTopic: tableStack.alarmTopic,
      contentFilesystemTable: tableStack.contentFilesystemTable,
      ucSecret: tableStack.ucSecret,
      api: hooksApiStack.api,
      webDomainName,
      encKeySecret: tableStack.encKeySecret,
      usageTable: tableStack.usageTable,
      subscriptionTable: tableStack.subscriptionsTable,
    });

    new TableWatcherServiceStack(this, "TableWatcherService", {
      stage: props.stage,
      redditPostsTable: tableStack.postTable,
      eventQueue: tableStack.eventQueue,
      eventTable: tableStack.scheduledEventsTable,
      alarmTopic: tableStack.alarmTopic,
      contentFilesystemTable: tableStack.contentFilesystemTable,
    });
  }
}
